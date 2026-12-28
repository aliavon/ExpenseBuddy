// Runs inside the server image: a real process receives SIGTERM while a request is in flight.
// The request must finish with 200 and the process must exit with code 0.
const http = require("node:http");
const { start, installSignalHandlers } = require("/home/app/src/server/lifecycle");

const noop = async () => {};

(async () => {
  const { server, stop } = await start({
    port: 0,
    requestListener: (req, res) => setTimeout(() => res.end("finished"), 1000),
    connectMongo: noop,
    closeMongo: async () => console.log("mongo closed"),
    connectRedis: noop,
    closeRedis: async () => console.log("redis closed"),
    failMode: "closed",
  });
  // the client lives in this process too, so the exit waits until it has read the answer
  let answered;
  const reply = new Promise((resolve) => (answered = resolve));
  installSignalHandlers(stop, {
    exit: async (code) => {
      await reply;
      process.exit(code);
    },
  });

  http.get({ port: server.address().port, agent: false }, (res) => {
    let body = "";
    res.on("data", (chunk) => (body += chunk));
    res.on("end", () => {
      console.log(`in-flight request answered ${res.statusCode} "${body}"`);
      answered();
    });
  });
  setTimeout(() => process.kill(process.pid, "SIGTERM"), 200);
})();
