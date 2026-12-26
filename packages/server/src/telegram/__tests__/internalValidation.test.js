jest.unmock("../../auth/rateLimiter");

const { EventEmitter } = require("events");
const { GraphQLError } = require("graphql");
const ERROR_CODES = require("../../constants/errorCodes");
const redisClient = require("../../auth/redisClient");
const { handleInternalTelegramRequest, ROUTES } = require("../internalHandler");

jest.mock("../linkService", () => ({
  previewLink: jest.fn(async () => ({ displayName: "A" })),
  confirmLink: jest.fn(async () => ({ linked: true })),
  rejectLink: jest.fn(async () => ({ rejected: true })),
}));
jest.mock("../botService", () => ({
  getHome: jest.fn(async () => ({})),
  getSummary: jest.fn(async () => ({})),
  getIncome: jest.fn(async () => ({})),
  getCategories: jest.fn(async () => ({})),
  getItemsPage: jest.fn(async () => ({})),
  getUnits: jest.fn(async () => ({})),
  findOrCreateItem: jest.fn(async () => ({})),
  createPurchase: jest.fn(async () => ({})),
}));

const linkService = require("../linkService");
const botService = require("../botService");

const secret = "s".repeat(32);
const previous = "p".repeat(32);
const TOKEN = "valid_token_value_12345";
const ITEM_ID = "64b7f0f2a1b2c3d4e5f60718";

function request({ url, body, headers, address = "10.0.0.1" }) {
  const req = new EventEmitter();
  req.method = "POST";
  req.url = url;
  req.headers = headers || { authorization: `Bearer ${secret}` };
  req.socket = { remoteAddress: address };
  req.destroy = jest.fn();
  process.nextTick(() => {
    if (body != null) req.emit("data", Buffer.from(body));
    req.emit("end");
  });
  return req;
}

async function call(options) {
  const res = { writeHead: jest.fn(), setHeader: jest.fn(), end: jest.fn() };
  await handleInternalTelegramRequest(request(options), res);
  return {
    status: res.writeHead.mock.calls[0][0],
    body: JSON.parse(res.end.mock.calls[0][0]),
    res,
  };
}

// route -> a valid body, the keys the route cannot do without, and the service that gets it
const ROUTE_TABLE = [
  {
    url: ROUTES.PREVIEW,
    valid: { token: TOKEN },
    required: ["token"],
    service: linkService.previewLink,
  },
  {
    url: ROUTES.CONFIRM,
    valid: { token: TOKEN, chatId: 123456, username: "anna_k" },
    required: ["token", "chatId"],
    service: linkService.confirmLink,
  },
  {
    url: ROUTES.REJECT,
    valid: { token: TOKEN },
    required: ["token"],
    service: linkService.rejectLink,
  },
  {
    url: ROUTES.HOME,
    valid: { chatId: 123456 },
    required: ["chatId"],
    service: botService.getHome,
  },
  {
    url: ROUTES.SUMMARY,
    valid: { chatId: 123456 },
    required: ["chatId"],
    service: botService.getSummary,
  },
  {
    url: ROUTES.INCOME,
    valid: { chatId: 123456 },
    required: ["chatId"],
    service: botService.getIncome,
  },
  {
    url: ROUTES.CATEGORIES,
    valid: { chatId: 123456, page: 1 },
    required: ["chatId"],
    service: botService.getCategories,
  },
  {
    url: ROUTES.ITEMS,
    valid: { chatId: 123456, category: "Food", page: 0 },
    required: ["chatId", "category"],
    service: botService.getItemsPage,
  },
  {
    url: ROUTES.UNITS,
    valid: { chatId: 123456 },
    required: ["chatId"],
    service: botService.getUnits,
  },
  {
    url: ROUTES.CREATE_ITEM,
    valid: { chatId: 123456, name: "Milk", category: "Food" },
    required: ["chatId", "name", "category"],
    service: botService.findOrCreateItem,
  },
  {
    url: ROUTES.CREATE_PURCHASE,
    valid: {
      chatId: 123456,
      itemId: ITEM_ID,
      quantity: 2,
      unit: "pcs",
      price: 8.5,
      date: "2026-08-20",
      note: "x",
    },
    required: ["chatId", "itemId", "quantity", "unit", "price", "date"],
    service: botService.createPurchase,
  },
];

const NUMERIC_KEYS = ["chatId", "page", "quantity", "price"];

describe("internal Telegram routes validate their bodies", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.TELEGRAM_BOT_SECRET = secret;
    jest
      .spyOn(redisClient, "getReadyClient")
      .mockRejectedValue(new Error("no redis in this test"));
  });

  afterEach(() => {
    delete process.env.TELEGRAM_BOT_SECRET;
    delete process.env.TELEGRAM_BOT_SECRET_PREVIOUS;
    jest.restoreAllMocks();
  });

  it("covers every route the handler serves", () => {
    expect(ROUTE_TABLE.map((r) => r.url).sort()).toEqual(
      Object.values(ROUTES).sort()
    );
  });

  describe.each(ROUTE_TABLE)("$url", ({ url, valid, required, service }) => {
    it("passes a valid body to the service", async () => {
      const { status } = await call({ url, body: JSON.stringify(valid) });

      expect(status).toBe(200);
      expect(service).toHaveBeenCalledTimes(1);
    });

    it.each(required)("answers 400 when %s is missing", async (key) => {
      const body = { ...valid };
      delete body[key];

      const { status, body: answer } = await call({
        url,
        body: JSON.stringify(body),
      });

      expect(status).toBe(400);
      expect(answer.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
      expect(service).not.toHaveBeenCalled();
    });

    it.each(Object.keys(valid))(
      "answers 400 when %s has the wrong type",
      async (key) => {
        for (const wrong of [{ nested: true }, [1], true]) {
          const { status } = await call({
            url,
            body: JSON.stringify({ ...valid, [key]: wrong }),
          });
          expect(status).toBe(400);
        }
        expect(service).not.toHaveBeenCalled();
      }
    );

    const numericKeys = Object.keys(valid).filter((k) =>
      NUMERIC_KEYS.includes(k)
    );
    // it.each refuses an empty list, and the link routes carry no numbers
    if (numericKeys.length > 0) {
      it.each(numericKeys)(
        "answers 400 when %s is not a finite number",
        async (key) => {
          for (const literal of ["1e999", "-1e999"]) {
            const raw = JSON.stringify({ ...valid, [key]: "__N__" }).replace(
              '"__N__"',
              literal
            );
            const { status } = await call({ url, body: raw });
            expect(status).toBe(400);
          }
          expect(service).not.toHaveBeenCalled();
        }
      );
    }
  });

  describe("create-purchase values", () => {
    const purchase = ROUTE_TABLE.find(
      (r) => r.url === ROUTES.CREATE_PURCHASE
    ).valid;
    const send = (patch) =>
      call({
        url: ROUTES.CREATE_PURCHASE,
        body: JSON.stringify({ ...purchase, ...patch }),
      });

    it.each([
      "2026-02-31",
      "2026-13-01",
      "2026-00-10",
      "2026-04-31",
      "2026-2-3",
      "tomorrow",
    ])("refuses the date %s", async (date) => {
      expect((await send({ date })).status).toBe(400);
      expect(botService.createPurchase).not.toHaveBeenCalled();
    });

    it("accepts 29 February of a leap year and refuses it otherwise", async () => {
      expect((await send({ date: "2028-02-29" })).status).toBe(200);
      expect((await send({ date: "2027-02-29" })).status).toBe(400);
    });

    it.each([0, -1, "5", 1e12])("refuses the amount %p", async (price) => {
      expect((await send({ price })).status).toBe(400);
      expect((await send({ quantity: price })).status).toBe(400);
      expect(botService.createPurchase).not.toHaveBeenCalled();
    });

    it("refuses an item id that is not an ObjectId", async () => {
      expect((await send({ itemId: "not-an-id" })).status).toBe(400);
    });

    it("drops fields the route does not know", async () => {
      await send({ discount: 99, isAdmin: true });

      const passed = botService.createPurchase.mock.calls[0][0];
      expect(passed.discount).toBeUndefined();
      expect(passed.isAdmin).toBeUndefined();
    });
  });
});

describe("internal Telegram secrets", () => {
  const url = ROUTES.HOME;
  const body = JSON.stringify({ chatId: 1 });
  let redis;

  function fakeRedis() {
    const store = new Map();
    const ttl = new Map();
    return {
      incr: async (k) => {
        store.set(k, (store.get(k) || 0) + 1);
        return store.get(k);
      },
      expire: async (k, s, mode) => {
        if (mode === "NX" && ttl.has(k)) return 0;
        ttl.set(k, s);
        return 1;
      },
      get: async (k) => (store.has(k) ? String(store.get(k)) : null),
      ttl: async (k) => ttl.get(k) ?? -1,
      del: async (k) => (store.delete(k) ? 1 : 0),
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.TELEGRAM_BOT_SECRET = secret;
    process.env.RATE_LIMIT_TELEGRAM_AUTH_PER_ADDRESS = "3";
    redis = fakeRedis();
    jest.spyOn(redisClient, "getReadyClient").mockResolvedValue(redis);
  });

  afterEach(() => {
    delete process.env.TELEGRAM_BOT_SECRET;
    delete process.env.TELEGRAM_BOT_SECRET_PREVIOUS;
    delete process.env.RATE_LIMIT_TELEGRAM_AUTH_PER_ADDRESS;
    jest.restoreAllMocks();
  });

  const withSecret = (value) => ({ authorization: `Bearer ${value}` });

  it("accepts the previous secret while a rotation is under way", async () => {
    process.env.TELEGRAM_BOT_SECRET_PREVIOUS = previous;

    expect(
      (await call({ url, body, headers: withSecret(previous) })).status
    ).toBe(200);
    expect(
      (await call({ url, body, headers: withSecret(secret) })).status
    ).toBe(200);
  });

  it("refuses the previous secret once it is no longer configured", async () => {
    expect(
      (await call({ url, body, headers: withSecret(previous) })).status
    ).toBe(401);
  });

  it("ignores a previous secret that is too short to be one", async () => {
    process.env.TELEGRAM_BOT_SECRET_PREVIOUS = "short";

    expect(
      (await call({ url, body, headers: withSecret("short") })).status
    ).toBe(401);
  });

  it("answers 401 to a wrong secret and 429 once the address is over the limit", async () => {
    const wrong = withSecret("x".repeat(32));

    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect((await call({ url, body, headers: wrong })).status).toBe(401);
    }
    const blocked = await call({ url, body, headers: wrong });

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe(ERROR_CODES.RATE_LIMITED);
    expect(blocked.res.setHeader).toHaveBeenCalledWith(
      "Retry-After",
      expect.any(String)
    );
  });

  it("blocks the address even when it then sends the right secret", async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await call({ url, body, headers: withSecret("x".repeat(32)) });
    }

    expect((await call({ url, body })).status).toBe(429);
  });

  it("does not count another address's failures against this one", async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await call({
        url,
        body,
        headers: withSecret("x".repeat(32)),
        address: "10.9.9.9",
      });
    }

    expect((await call({ url, body, address: "10.0.0.2" })).status).toBe(200);
  });

  it("does not count successful requests", async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect((await call({ url, body })).status).toBe(200);
    }
  });

  it("carries on when the limiter cannot reach Redis", async () => {
    redisClient.getReadyClient.mockRejectedValue(new Error("down"));
    jest.spyOn(console, "warn").mockImplementation();

    expect((await call({ url, body })).status).toBe(200);
  });

  it("maps a limiter error that is not a rate limit to a server error, not a 429", async () => {
    const limiter = require("../../auth/rateLimiter");
    jest
      .spyOn(limiter, "assertNotLimited")
      .mockRejectedValue(new GraphQLError("boom"));
    jest.spyOn(console, "error").mockImplementation();

    expect((await call({ url, body })).status).toBe(500);
  });
});
