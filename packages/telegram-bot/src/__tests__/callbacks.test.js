const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { createSessionStore } = require("../sessionStore");
const { handleCallback, handleText } = require("../conversation");

const CHAT = 41;
const OTHER_CHAT = 42;

const HOME = { todayTotal: 1, thisMonthTotal: 2, lastMonthTotal: 3, todayIso: "2026-08-20", yesterdayIso: "2026-08-19" };

// An API double that records every call and answers like a healthy server. A test turns one
// method into a failure by passing it in `overrides`.
function fakeApi(overrides = {}) {
  const calls = [];
  const record = (name, answer) => async (...args) => {
    calls.push({ name, args });
    return typeof answer === "function" ? answer(...args) : answer;
  };
  const api = {
    calls,
    getHome: record("getHome", { ok: true, data: HOME }),
    getSummary: record("getSummary", { ok: true, data: { recent: [], categories: [] } }),
    getIncome: record("getIncome", { ok: true, data: { thisMonth: 5, lastMonth: 6 } }),
    getCategories: record("getCategories", (chatId, page) => ({
      ok: true,
      data: { items: ["Dairy", "Bakery"], page, hasPrev: page > 0, hasMore: true },
    })),
    getItems: record("getItems", (chatId, category, page) => ({
      ok: true,
      data: { items: [{ id: "i1", name: "Milk" }, { id: "i2", name: "Eggs" }], page, hasPrev: page > 0, hasMore: false },
    })),
    getUnits: record("getUnits", { ok: true, data: { units: ["pcs", "kg"] } }),
    createItem: record("createItem", ({ name, category }) => ({
      ok: true,
      data: { id: "i1", name, category, existing: false },
    })),
    createPurchase: record("createPurchase", {
      ok: true,
      data: { itemName: "Milk", quantity: 2, unit: "l", price: 8 },
    }),
  };
  for (const [name, answer] of Object.entries(overrides)) {
    api[name] = record(name, answer);
  }
  return api;
}

const FAILURE = { ok: false, error: { code: "X", message: "Server said no" } };

function draftSession(extra = {}) {
  return {
    category: "Dairy",
    itemId: "i1",
    itemName: "Milk",
    quantity: 2,
    unit: "l",
    price: 8,
    date: "2026-08-20",
    note: "",
    categoryPage: 0,
    itemPage: 0,
    categoryOptions: ["Dairy", "Bakery"],
    itemOptions: [{ id: "i1", name: "Milk" }, { id: "i2", name: "Eggs" }],
    step: "confirm",
    awaiting: null,
    ...extra,
  };
}

async function press(data, { api = fakeApi(), session } = {}) {
  const sessions = createSessionStore();
  if (session) {
    sessions.set(CHAT, session);
  }
  const screen = await handleCallback(data, { api, sessions, chatId: CHAT });
  return { screen, api, sessions };
}

function buttons(screen) {
  return (screen.reply_markup?.inline_keyboard || []).flat().map((b) => b.callback_data);
}

// One row per callback the bot understands: what it is pressed with, what the user sees next,
// and what the conversation remembers. Callbacks that need a draft start from one.
const SCREENS = [
  { data: "menu", text: /Today: 1.00 zł/, state: (s) => assert.equal(s, undefined) },
  { data: "sum", text: /Recent purchases/ },
  { data: "inc", text: /This month: 5.00 zł/ },
  { data: "add", text: /Choose a day/, state: (s) => assert.equal(s.step, "date") },
  { data: "again", session: draftSession(), text: /Choose a day/, state: (s) => assert.equal(s.itemId, null) },
  { data: "same", session: draftSession(), text: /Category: Dairy/, state: (s) => assert.equal(s.step, "item") },
  { data: "recat", session: draftSession(), text: /Choose a category/, state: (s) => assert.equal(s.date, "2026-08-20") },
  { data: "back:date", text: /Choose a day/ },
  { data: "cancel:date", text: /Choose a day/ },
  { data: "back:cat", text: /Choose a category/ },
  { data: "cancel:cat", text: /Choose a category/ },
  { data: "back:item", session: draftSession(), text: /Category: Dairy/ },
  { data: "back:qty", session: draftSession(), text: /quantity, unit/ },
  { data: "cancel:note", session: draftSession({ awaiting: "note" }), text: /Check this purchase/, state: (s) => assert.equal(s.awaiting, null) },
  { data: "cat:p:1", text: /Choose a category/, state: (s) => assert.equal(s.categoryPage, 1) },
  { data: "cat:i:0:1", text: /Category: Bakery/, state: (s) => assert.equal(s.category, "Bakery") },
  { data: "cat:new", text: /new category name/, state: (s) => assert.equal(s.awaiting, "category") },
  { data: "item:p:1", session: draftSession(), text: /Category: Dairy/, state: (s) => assert.equal(s.itemPage, 1) },
  { data: "item:i:0:1", session: draftSession({ itemOptions: [], itemPage: 5 }), text: /quantity, unit/, state: (s) => assert.equal(s.itemName, "Eggs") },
  { data: "date:today", text: /Choose a category/, state: (s) => assert.equal(s.date, "2026-08-20") },
  { data: "date:yesterday", text: /Choose a category/, state: (s) => assert.equal(s.date, "2026-08-19") },
  { data: "date:custom", text: /YYYY-MM-DD/, state: (s) => assert.equal(s.awaiting, "date") },
  { data: "note", session: draftSession(), text: /Send a note/, state: (s) => assert.equal(s.awaiting, "note") },
  { data: "ok", session: draftSession(), text: /Added Milk/, state: (s) => assert.equal(s.step, "done") },
];

describe("every bot callback", () => {
  for (const row of SCREENS) {
    it(`"${row.data}" shows the next screen`, async () => {
      const { screen, sessions } = await press(row.data, { session: row.session });

      assert.ok(screen, "a screen is returned");
      assert.match(screen.text, row.text);
      assert.ok(screen.reply_markup.inline_keyboard.length > 0, "the screen has buttons");
      row.state?.(sessions.get(CHAT) || undefined);
    });
  }

  it("covers every callback the keyboards can send", () => {
    const covered = new Set(SCREENS.map((row) => row.data));
    for (const data of ["menu", "sum", "inc", "add", "again", "same", "recat", "note", "ok", "date:today", "date:yesterday", "date:custom", "cat:new"]) {
      assert.ok(covered.has(data), `${data} is tested`);
    }
  });

  it("an unknown callback is ignored and calls no API", async () => {
    const { screen, api } = await press("zzz:unknown");

    assert.equal(screen, null);
    assert.deepEqual(api.calls, []);
  });
});

describe("callbacks when the server refuses", () => {
  const ASKING = [
    ["menu", "getHome", /Could not load menu/],
    ["sum", "getSummary", /Server said no/],
    ["inc", "getIncome", /Server said no/],
    ["date:today", "getHome", /Server said no/],
    ["cat:p:1", "getCategories", /Server said no/],
    ["back:cat", "getCategories", /Server said no/],
    ["item:p:1", "getItems", /Server said no/],
    ["back:item", "getItems", /Server said no/],
  ];

  for (const [data, method, text] of ASKING) {
    it(`"${data}" shows the refusal and a way back`, async () => {
      const { screen } = await press(data, {
        api: fakeApi({ [method]: FAILURE }),
        session: draftSession(),
      });

      assert.match(screen.text, text);
      assert.ok(buttons(screen).includes("menu"));
    });
  }

  it("a refused Create keeps the draft so it can be retried, and says why", async () => {
    const { screen, sessions } = await press("ok", {
      api: fakeApi({ createPurchase: { ok: false, error: { code: "ITEM_NOT_FOUND", message: "Item not found" } } }),
      session: draftSession(),
    });

    assert.match(screen.text, /Item not found/);
    assert.equal(sessions.get(CHAT).step, "confirm");
  });

  it("an item the server refuses leaves the user on a screen with a way back", async () => {
    const api = fakeApi({ createItem: FAILURE });
    const sessions = createSessionStore();
    sessions.set(CHAT, draftSession({ step: "item" }));

    const screen = await handleText("Bread", { api, sessions, chatId: CHAT });

    assert.match(screen.text, /Server said no/);
    assert.ok(buttons(screen).includes("menu"));
  });
});

describe("one chat never reaches another chat's conversation", () => {
  it("Create from a chat with no draft sends nothing, even while another chat has one ready", async () => {
    const sessions = createSessionStore();
    sessions.set(CHAT, draftSession());
    const api = fakeApi();

    const screen = await handleCallback("ok", { api, sessions, chatId: OTHER_CHAT });

    assert.match(screen.text, /already handled/);
    assert.equal(api.calls.filter((c) => c.name === "createPurchase").length, 0);
    assert.equal(sessions.get(CHAT).step, "confirm");
  });

  it("every server call carries the pressing chat's id and no family id", async () => {
    const sessions = createSessionStore();
    sessions.set(OTHER_CHAT, draftSession());
    const api = fakeApi();

    await handleCallback("ok", { api, sessions, chatId: OTHER_CHAT });
    await handleCallback("sum", { api, sessions, chatId: OTHER_CHAT });
    await handleCallback("cat:p:0", { api, sessions, chatId: OTHER_CHAT });

    for (const call of api.calls) {
      assert.equal(call.args[0]?.chatId ?? call.args[0], OTHER_CHAT, `${call.name} is asked for the pressing chat`);
      assert.equal(JSON.stringify(call.args).includes("familyId"), false);
    }
  });
});
