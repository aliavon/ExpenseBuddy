const http = require("node:http");
const { EventEmitter } = require("node:events");

const {
  isHealthPath,
  checkHealth,
  createHealthHandler,
  connectRedisForStart,
  shutdown,
  installSignalHandlers,
  start,
} = require("../lifecycle");

const ok = () => Promise.resolve();
const down = () => Promise.reject(new Error("connection refused"));

function listen(listener) {
  return new Promise((resolve) => {
    const server = http.createServer(listener);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function request(server, { method = "GET", path = "/healthz" } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port: server.address().port,
        method,
        path,
        agent: false,
      },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () =>
          resolve({ status: res.statusCode, body, headers: res.headers })
        );
      }
    );
    req.on("error", reject);
    req.end();
  });
}

describe("server lifecycle", () => {
  beforeEach(() => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  describe("health endpoint", () => {
    let server;
    afterEach(() => new Promise((resolve) => server.close(resolve)));

    const serve = async (probes) => {
      server = await listen(createHealthHandler(probes));
      return server;
    };

    it("answers 200 with a bare status when mongo and redis answer", async () => {
      await serve({ pingMongo: ok, pingRedis: ok });

      const response = await request(server);

      expect(response.status).toBe(200);
      expect(JSON.parse(response.body)).toEqual({ status: "ok" });
    });

    it("answers 503 when redis is down", async () => {
      await serve({ pingMongo: ok, pingRedis: down });

      const response = await request(server);

      expect(response.status).toBe(503);
      expect(JSON.parse(response.body)).toEqual({ status: "unavailable" });
    });

    it("answers 503 when mongo is down", async () => {
      await serve({ pingMongo: down, pingRedis: ok });

      expect((await request(server)).status).toBe(503);
    });

    it("answers 503 when a dependency hangs past the probe timeout", async () => {
      await serve({
        pingMongo: ok,
        pingRedis: () => new Promise(() => {}),
        timeoutMs: 50,
      });

      expect((await request(server)).status).toBe(503);
    });

    it("does not say which dependency failed", async () => {
      await serve({ pingMongo: down, pingRedis: down });

      const { body } = await request(server);

      expect(body).not.toMatch(/mongo|redis|refused/i);
    });

    it("refuses other methods", async () => {
      await serve({ pingMongo: ok, pingRedis: ok });

      expect((await request(server, { method: "POST" })).status).toBe(405);
    });

    it("recognises only the exact path, with or without a query", () => {
      expect(isHealthPath("/healthz")).toBe(true);
      expect(isHealthPath("/healthz?x=1")).toBe(true);
      expect(isHealthPath("/healthz/extra")).toBe(false);
      expect(isHealthPath("/graphql")).toBe(false);
      expect(isHealthPath(undefined)).toBe(false);
    });

    it("checkHealth is false when one probe fails", async () => {
      expect(await checkHealth({ pingMongo: ok, pingRedis: down })).toBe(false);
      expect(await checkHealth({ pingMongo: ok, pingRedis: ok })).toBe(true);
    });
  });

  describe("start", () => {
    const base = () => ({
      port: 0,
      requestListener: (req, res) => res.end("hello"),
      connectMongo: jest.fn(ok),
      closeMongo: jest.fn(ok),
      connectRedis: jest.fn(ok),
      closeRedis: jest.fn(ok),
      failMode: "closed",
      redisStartTimeoutMs: 100,
      redisRetryDelayMs: 10,
    });

    it("connects both databases before it listens", async () => {
      const order = [];
      const options = base();
      options.connectMongo = jest.fn(async () => order.push("mongo"));
      options.connectRedis = jest.fn(async () => order.push("redis"));
      const originalListen = http.Server.prototype.listen;
      jest
        .spyOn(http.Server.prototype, "listen")
        .mockImplementation(function (...args) {
          order.push("listen");
          return originalListen.apply(this, args);
        });

      const { server, stop } = await start(options);

      expect(order).toEqual(["mongo", "redis", "listen"]);
      expect((await request(server, { path: "/" })).body).toBe("hello");
      await stop();
    });

    it("rejects without listening or touching redis when mongo cannot connect", async () => {
      const options = base();
      options.connectMongo = jest.fn(down);
      const listenSpy = jest.spyOn(http.Server.prototype, "listen");

      await expect(start(options)).rejects.toThrow("connection refused");

      expect(options.connectRedis).not.toHaveBeenCalled();
      expect(listenSpy).not.toHaveBeenCalled();
    });

    it("rejects without listening when redis stays unreachable and revocation fails closed", async () => {
      const options = base();
      options.connectRedis = jest.fn(down);
      const listenSpy = jest.spyOn(http.Server.prototype, "listen");

      await expect(start(options)).rejects.toThrow("Redis is not reachable");

      expect(options.connectRedis.mock.calls.length).toBeGreaterThan(1);
      expect(listenSpy).not.toHaveBeenCalled();
    });

    it("waits for redis that comes up a little later", async () => {
      const options = base();
      options.redisStartTimeoutMs = 2000;
      let attempts = 0;
      options.connectRedis = jest.fn(() => (++attempts < 3 ? down() : ok()));

      const { stop } = await start(options);

      expect(attempts).toBe(3);
      await stop();
    });

    it("starts without redis when revocation fails open", async () => {
      const options = base();
      options.failMode = "open";
      options.connectRedis = jest.fn(down);

      const { server, stop } = await start(options);

      expect(options.connectRedis).toHaveBeenCalledTimes(1);
      expect(server.listening).toBe(true);
      await stop();
    });

    it("connectRedisForStart reports the last redis error", async () => {
      await expect(
        connectRedisForStart({
          connectRedis: down,
          failMode: "closed",
          timeoutMs: 30,
          retryDelayMs: 10,
        })
      ).rejects.toThrow("connection refused");
    });
  });

  describe("shutdown", () => {
    it("lets an in-flight request finish, then closes the databases", async () => {
      const events = [];
      let release;
      const gate = new Promise((resolve) => (release = resolve));
      const server = await listen((req, res) => {
        events.push("request started");
        gate.then(() => {
          events.push("request finished");
          res.end("done");
        });
      });
      const closeMongo = jest.fn(async () => events.push("mongo closed"));
      const closeRedis = jest.fn(async () => events.push("redis closed"));

      const inFlight = request(server, { path: "/slow" });
      await new Promise((resolve) => setTimeout(resolve, 50));
      const stopping = shutdown({
        server,
        closeMongo,
        closeRedis,
        timeoutMs: 2000,
      });
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(closeMongo).not.toHaveBeenCalled();
      await expect(request(server, { path: "/new" })).rejects.toThrow();

      release();
      const response = await inFlight;
      await stopping;

      expect(response.status).toBe(200);
      expect(response.body).toBe("done");
      expect(events.slice(0, 2)).toEqual([
        "request started",
        "request finished",
      ]);
      expect(events).toEqual(
        expect.arrayContaining(["mongo closed", "redis closed"])
      );
    });

    it("rejects when a request never finishes before the deadline", async () => {
      let arrived;
      const received = new Promise((resolve) => (arrived = resolve));
      const server = await listen(() => arrived());
      const pending = request(server).catch(() => {});
      await received;

      await expect(
        shutdown({ server, closeMongo: ok, closeRedis: ok, timeoutMs: 100 })
      ).rejects.toThrow("shutdown timed out");

      server.closeAllConnections();
      await pending;
    });
  });

  describe("signal handlers", () => {
    const setup = (stop) => {
      const processRef = new EventEmitter();
      const exit = jest.fn();
      installSignalHandlers(stop, { exit, processRef });
      return { processRef, exit };
    };
    const settle = () => new Promise((resolve) => setImmediate(resolve));

    beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));

    it("exits with 0 after SIGTERM once the stop finished", async () => {
      const stop = jest.fn(ok);
      const { processRef, exit } = setup(stop);

      processRef.emit("SIGTERM");
      await settle();

      expect(stop).toHaveBeenCalledTimes(1);
      expect(exit).toHaveBeenCalledWith(0);
    });

    it("exits with 0 after SIGINT", async () => {
      const { processRef, exit } = setup(jest.fn(ok));

      processRef.emit("SIGINT");
      await settle();

      expect(exit).toHaveBeenCalledWith(0);
    });

    it("exits with 1 when the stop fails", async () => {
      const { processRef, exit } = setup(jest.fn(down));

      processRef.emit("SIGTERM");
      await settle();

      expect(exit).toHaveBeenCalledWith(1);
    });

    it("stops once when two signals arrive", async () => {
      const stop = jest.fn(ok);
      const { processRef } = setup(stop);

      processRef.emit("SIGTERM");
      processRef.emit("SIGINT");
      await settle();

      expect(stop).toHaveBeenCalledTimes(1);
    });
  });
});
