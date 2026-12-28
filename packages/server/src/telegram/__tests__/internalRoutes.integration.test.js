const { EventEmitter } = require("events");
const mongoose = require("mongoose");
const {
  Currency,
  Family,
  User,
  Item,
  Purchase,
  FamilyIncome,
  InventoryStock,
  InventoryMovement,
} = require("../../database/schemas");
const ERROR_CODES = require("../../constants/errorCodes");
const { handleInternalTelegramRequest, ROUTES } = require("../internalHandler");

// Throttling of bad secrets has its own tests; without Redis it would only log a warning per call.
jest.mock("../../auth/rateLimiter", () => ({
  assertNotLimited: jest.fn().mockResolvedValue(undefined),
  recordFailure: jest.fn().mockResolvedValue(undefined),
}));

const SECRET = "s".repeat(32);
const CHAT_A = "1001";
const CHAT_B = "2002";
const CHAT_NO_FAMILY = "3003";
const CHAT_UNLINKED = "4004";

function post(url, body) {
  const req = new EventEmitter();
  req.method = "POST";
  req.url = url;
  req.headers = { authorization: `Bearer ${SECRET}` };
  req.destroy = jest.fn();
  process.nextTick(() => {
    req.emit("data", Buffer.from(JSON.stringify(body)));
    req.emit("end");
  });
  return req;
}

async function call(route, body) {
  const res = { writeHead: jest.fn(), end: jest.fn(), setHeader: jest.fn() };
  await handleInternalTelegramRequest(post(route, body), res);
  return {
    status: res.writeHead.mock.calls[0][0],
    body: JSON.parse(res.end.mock.calls[0][0]),
  };
}

async function seedFamily(label, chatId, currency) {
  const user = await User.create({
    firstName: label,
    lastName: "Tester",
    email: `${label.toLowerCase()}@example.com`,
    password: "securePassword123",
    telegramChatId: chatId,
  });
  const family = await Family.create({
    name: `Family ${label}`,
    ownerId: user._id,
    currency: currency._id,
    timezone: "Europe/Warsaw",
  });
  await User.updateOne({ _id: user._id }, { familyId: family._id });
  const item = await Item.create({
    familyId: family._id,
    name: `Milk ${label}`,
    category: `Dairy ${label}`,
  });
  const now = new Date();
  await Purchase.create({
    familyId: family._id,
    createdByUserId: user._id,
    itemId: item._id,
    quantity: 1,
    unit: `unit-${label}`,
    price: label === "Alice" ? 10 : 1000,
    date: now,
  });
  await FamilyIncome.create({
    familyId: family._id,
    date: now,
    amount: label === "Alice" ? 100 : 5000,
    typeId: new mongoose.Types.ObjectId(),
    contributorId: user._id,
    currencyId: currency._id,
  });
  return { user, family, item };
}

async function counts() {
  return {
    purchases: await Purchase.countDocuments({}).setOptions({
      skipTenantScope: true,
    }),
    items: await Item.countDocuments({}).setOptions({ skipTenantScope: true }),
    stocks: await InventoryStock.countDocuments({}).setOptions({
      skipTenantScope: true,
    }),
    movements: await InventoryMovement.countDocuments({}).setOptions({
      skipTenantScope: true,
    }),
  };
}

describe("internal Telegram routes against a real database", () => {
  let a;
  let b;

  beforeEach(async () => {
    process.env.TELEGRAM_BOT_SECRET = SECRET;
    const currency = await Currency.create({
      name: "Zloty",
      code: "PLN",
      symbol: "zł",
    });
    a = await seedFamily("Alice", CHAT_A, currency);
    b = await seedFamily("Bob", CHAT_B, currency);
    await User.create({
      firstName: "Solo",
      lastName: "Tester",
      email: "solo@example.com",
      password: "securePassword123",
      telegramChatId: CHAT_NO_FAMILY,
    });
  });

  afterEach(() => {
    delete process.env.TELEGRAM_BOT_SECRET;
  });

  const validBody = (chatId) => ({
    [ROUTES.HOME]: { chatId },
    [ROUTES.SUMMARY]: { chatId },
    [ROUTES.INCOME]: { chatId },
    [ROUTES.CATEGORIES]: { chatId, page: 0 },
    [ROUTES.ITEMS]: { chatId, category: "Dairy Alice", page: 0 },
    [ROUTES.UNITS]: { chatId },
    [ROUTES.CREATE_ITEM]: { chatId, name: "Bread", category: "Bakery" },
    [ROUTES.CREATE_PURCHASE]: {
      chatId,
      itemId: String(new mongoose.Types.ObjectId()),
      quantity: 1,
      unit: "pcs",
      price: 2,
      date: "2026-01-15",
    },
  });

  const MY_ROUTES = [
    ROUTES.HOME,
    ROUTES.SUMMARY,
    ROUTES.INCOME,
    ROUTES.CATEGORIES,
    ROUTES.ITEMS,
    ROUTES.UNITS,
    ROUTES.CREATE_ITEM,
    ROUTES.CREATE_PURCHASE,
  ];
  const FAMILY_ROUTES = MY_ROUTES.filter((route) => route !== ROUTES.HOME);

  describe("each route answers a linked family member", () => {
    it.each([
      [ROUTES.HOME, (data) => expect(data.hasFamily).toBe(true)],
      [
        ROUTES.SUMMARY,
        (data) => expect(data.recent[0].name).toBe("Milk Alice"),
      ],
      [
        ROUTES.INCOME,
        (data) => expect(data.thisMonth + data.lastMonth).toBe(100),
      ],
      [
        ROUTES.CATEGORIES,
        (data) => expect(data.items).toEqual(["Dairy Alice"]),
      ],
      [
        ROUTES.ITEMS,
        (data) => expect(data.items.map((i) => i.name)).toEqual(["Milk Alice"]),
      ],
      [ROUTES.UNITS, (data) => expect(data.units).toContain("unit-Alice")],
      [ROUTES.CREATE_ITEM, (data) => expect(data.existing).toBe(false)],
    ])("%s", async (route, check) => {
      const { status, body } = await call(route, validBody(CHAT_A)[route]);

      expect(status).toBe(200);
      expect(body.ok).toBe(true);
      check(body.data);
    });

    it(ROUTES.CREATE_PURCHASE, async () => {
      const { status, body } = await call(ROUTES.CREATE_PURCHASE, {
        ...validBody(CHAT_A)[ROUTES.CREATE_PURCHASE],
        itemId: String(a.item._id),
      });

      expect(status).toBe(200);
      expect(body.data).toMatchObject({
        itemName: "Milk Alice",
        inventoryApplied: true,
      });
    });
  });

  describe("each route refuses a chat that is not linked", () => {
    it.each(MY_ROUTES)("%s", async (route) => {
      const before = await counts();

      const { status, body } = await call(
        route,
        validBody(CHAT_UNLINKED)[route]
      );

      expect(status).toBe(404);
      expect(body.error.code).toBe(ERROR_CODES.TELEGRAM_NOT_LINKED);
      expect(await counts()).toEqual(before);
    });
  });

  describe("each family route refuses a user who is in no family", () => {
    it.each(FAMILY_ROUTES)("%s", async (route) => {
      const before = await counts();

      const { status, body } = await call(
        route,
        validBody(CHAT_NO_FAMILY)[route]
      );

      expect(status).toBe(409);
      expect(body.error.code).toBe(ERROR_CODES.USER_NOT_IN_FAMILY);
      expect(await counts()).toEqual(before);
    });

    it(`${ROUTES.HOME} reports no family instead of failing`, async () => {
      const { status, body } = await call(ROUTES.HOME, {
        chatId: CHAT_NO_FAMILY,
      });

      expect(status).toBe(200);
      expect(body.data).toMatchObject({ hasFamily: false, todayTotal: 0 });
    });
  });

  describe("a member of family A never sees or changes family B's data", () => {
    it("shows only A's totals, categories, items, units and income", async () => {
      const home = (await call(ROUTES.HOME, { chatId: CHAT_A })).body.data;
      expect(home.thisMonthTotal + home.lastMonthTotal).toBe(10);

      const income = (await call(ROUTES.INCOME, { chatId: CHAT_A })).body.data;
      expect(income.thisMonth + income.lastMonth).toBe(100);

      const summary = (await call(ROUTES.SUMMARY, { chatId: CHAT_A })).body
        .data;
      expect(summary.recent.map((row) => row.name)).toEqual(["Milk Alice"]);
      expect(summary.categories.map((row) => row.name)).not.toContain(
        "Dairy Bob"
      );

      const categories = (await call(ROUTES.CATEGORIES, { chatId: CHAT_A }))
        .body.data;
      expect(categories.items).toEqual(["Dairy Alice"]);

      const units = (await call(ROUTES.UNITS, { chatId: CHAT_A })).body.data;
      expect(units.units).not.toContain("unit-Bob");
    });

    it("lists nothing when A asks for B's category", async () => {
      const { body } = await call(ROUTES.ITEMS, {
        chatId: CHAT_A,
        category: "Dairy Bob",
      });

      expect(body.data.items).toEqual([]);
    });

    it("creates a new item for A rather than returning B's item of the same name", async () => {
      const before = await counts();

      const { body } = await call(ROUTES.CREATE_ITEM, {
        chatId: CHAT_A,
        name: "Milk Bob",
        category: "Dairy Bob",
      });

      expect(body.data.existing).toBe(false);
      expect(body.data.id).not.toBe(String(b.item._id));
      const created = await Item.findById(body.data.id).setOptions({
        skipTenantScope: true,
      });
      expect(String(created.familyId)).toBe(String(a.family._id));
      expect((await counts()).items).toBe(before.items + 1);
    });

    it("refuses a purchase of B's item and writes nothing", async () => {
      const before = await counts();

      const { status, body } = await call(ROUTES.CREATE_PURCHASE, {
        chatId: CHAT_A,
        itemId: String(b.item._id),
        quantity: 1,
        unit: "pcs",
        price: 3,
        date: "2026-01-15",
      });

      expect(status).toBe(404);
      expect(body.error.code).toBe(ERROR_CODES.ITEM_NOT_FOUND);
      expect(await counts()).toEqual(before);
    });
  });
});
