const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { createBot } = require("../bot");
const { createSessionStore } = require("../sessionStore");

const TOKEN = "a".repeat(30);
const USER = 77;

function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function makeApi(overrides = {}) {
  const calls = [];
  const wrap = (name, fn) => async (...args) => {
    calls.push(name);
    return fn(...args);
  };
  const base = {
    previewLink: async () => ({ ok: true, data: { displayName: "Anna" } }),
    confirmLink: async () => ({ ok: true, data: { username: "anna_k" } }),
    rejectLink: async () => ({ ok: true }),
    getHome: async () => ({ ok: true, data: { todayTotal: 1, thisMonthTotal: 2, lastMonthTotal: 3, todayIso: "2026-08-20", yesterdayIso: "2026-08-19" } }),
    getSummary: async () => ({ ok: true, data: { recent: [], categories: [] } }),
    getIncome: async () => ({ ok: true, data: { thisMonth: 1, lastMonth: 2 } }),
    getCategories: async () => ({ ok: true, data: { items: [], page: 0, hasPrev: false, hasMore: false } }),
    getItems: async () => ({ ok: true, data: { items: [], page: 0, hasPrev: false, hasMore: false } }),
    getUnits: async () => ({ ok: true, data: { units: [] } }),
    createItem: async () => ({ ok: false, error: { message: "no" } }),
    createPurchase: async () => ({ ok: false, error: { message: "no" } }),
    ...overrides,
  };
  const api = { calls };
  for (const [name, fn] of Object.entries(base)) {
    api[name] = wrap(name, fn);
  }
  return api;
}

function startBot(api, { editFails = false } = {}) {
  const sent = [];
  const sessions = createSessionStore();
  const bot = createBot({ token: "123:abc", api, sessions });
  bot.botInfo = { id: 1, is_bot: true, first_name: "B", username: "b" };
  bot.api.config.use(async (prev, method, payload) => {
    sent.push({ method, payload });
    if (editFails && method === "editMessageText") {
      return { ok: false, error_code: 400, description: "message can't be edited" };
    }
    return { ok: true, result: true };
  });
  return { bot, sent, sessions };
}

let updateId = 0;
const from = { id: USER, is_bot: false, first_name: "T", username: "tester" };
const privateChat = { id: USER, type: "private" };

const message = (text) => ({
  update_id: ++updateId,
  message: {
    message_id: 1,
    date: 1,
    chat: privateChat,
    from,
    text,
    entities: text.startsWith("/")
      ? [{ type: "bot_command", offset: 0, length: text.split(" ")[0].length }]
      : undefined,
  },
});

const press = (data) => ({
  update_id: ++updateId,
  callback_query: {
    id: String(updateId),
    from,
    chat_instance: "x",
    data,
    message: { message_id: 9, date: 1, chat: privateChat, text: "old" },
  },
});

const methods = (sent) => sent.map((s) => s.method);
const textOf = (sent, method) => sent.find((s) => s.method === method)?.payload.text;

describe("bot /start", () => {
  it("asks for confirmation when the link token is valid", async () => {
    const { bot, sent } = startBot(makeApi());

    await bot.handleUpdate(message(`/start ${TOKEN}`));

    assert.match(textOf(sent, "sendMessage"), /Link this Telegram to Anna/);
    const keyboard = sent[0].payload.reply_markup.inline_keyboard[0];
    assert.deepEqual(keyboard.map((b) => b.callback_data), [`y:${TOKEN}`, `n:${TOKEN}`]);
  });

  it("says the link is expired when the server does not know the token", async () => {
    const { bot, sent } = startBot(makeApi({ previewLink: async () => ({ ok: false, error: { message: "x" } }) }));

    await bot.handleUpdate(message(`/start ${TOKEN}`));

    assert.match(textOf(sent, "sendMessage"), /invalid or expired/);
  });

  it("shows the home screen to a linked user and clears a half-finished draft", async () => {
    const { bot, sent, sessions } = startBot(makeApi());
    sessions.set(USER, { step: "confirm" });

    await bot.handleUpdate(message("/start"));

    assert.match(textOf(sent, "sendMessage"), /Today: 1.00 zł/);
    assert.equal(sessions.get(USER), null);
  });

  it("stays silent for a user who is not linked", async () => {
    const { bot, sent } = startBot(makeApi({ getHome: async () => ({ ok: false, error: { message: "x" } }) }));

    await bot.handleUpdate(message("/start"));

    assert.deepEqual(sent, []);
  });

  it("survives the server API throwing", async () => {
    const { bot, sent } = startBot(makeApi({ getHome: async () => { throw new Error("boom"); } }));

    await bot.handleUpdate(message("/start"));

    assert.deepEqual(sent, []);
  });
});

describe("bot link buttons", () => {
  it("Yes links the chat and shows the home screen in place", async () => {
    const api = makeApi();
    const { bot, sent } = startBot(api);

    await bot.handleUpdate(press(`y:${TOKEN}`));

    assert.deepEqual(methods(sent), ["answerCallbackQuery", "editMessageText"]);
    assert.match(sent[1].payload.text, /Today: 1.00 zł/);
    assert.ok(api.calls.includes("confirmLink"));
  });

  it("Yes still confirms the link when the home screen cannot be loaded", async () => {
    const { bot, sent } = startBot(makeApi({ getHome: async () => ({ ok: false, error: { message: "x" } }) }));

    await bot.handleUpdate(press(`y:${TOKEN}`));

    assert.match(textOf(sent, "editMessageText"), /now linked/);
  });

  it("No cancels without linking", async () => {
    const api = makeApi();
    const { bot, sent } = startBot(api);

    await bot.handleUpdate(press(`n:${TOKEN}`));

    assert.match(textOf(sent, "editMessageText"), /Linking cancelled/);
    assert.ok(api.calls.includes("rejectLink"));
    assert.ok(!api.calls.includes("confirmLink"));
  });

  it("a refused link shows the server's reason", async () => {
    const { bot, sent } = startBot(makeApi({ confirmLink: async () => ({ ok: false, error: { message: "Link expired" } }) }));

    await bot.handleUpdate(press(`y:${TOKEN}`));

    assert.equal(textOf(sent, "editMessageText"), "Link expired");
  });
});

describe("bot menu buttons and typed text", () => {
  it("a menu button edits the message in place", async () => {
    const { bot, sent } = startBot(makeApi());

    await bot.handleUpdate(press("sum"));

    assert.deepEqual(methods(sent), ["answerCallbackQuery", "editMessageText"]);
    assert.match(sent[1].payload.text, /Recent purchases/);
  });

  it("sends a new message when the old one can no longer be edited", async () => {
    const { bot, sent } = startBot(makeApi(), { editFails: true });

    await bot.handleUpdate(press("sum"));

    assert.ok(methods(sent).includes("sendMessage"));
  });

  it("an unknown button is only acknowledged", async () => {
    const { bot, sent } = startBot(makeApi());

    await bot.handleUpdate(press("zzz"));

    assert.deepEqual(methods(sent), ["answerCallbackQuery"]);
  });

  it("a button whose handler throws is still acknowledged and the bot keeps working", async () => {
    const { bot, sent } = startBot(makeApi({ getSummary: async () => { throw new Error("boom"); } }));

    await bot.handleUpdate(press("sum"));

    assert.deepEqual(methods(sent), ["answerCallbackQuery"]);
  });

  it("the same button pressed twice at once is handled once", async () => {
    const gate = deferred();
    const api = makeApi({ getSummary: async () => { await gate.promise; return { ok: true, data: { recent: [], categories: [] } }; } });
    const { bot, sent } = startBot(api);

    const first = bot.handleUpdate(press("sum"));
    await new Promise((r) => setImmediate(r));
    await bot.handleUpdate(press("sum"));
    gate.resolve();
    await first;

    assert.equal(api.calls.filter((c) => c === "getSummary").length, 1);
    assert.equal(methods(sent).filter((m) => m === "editMessageText").length, 1);
  });

  it("typed text continues the draft", async () => {
    const { bot, sent, sessions } = startBot(makeApi());
    sessions.set(USER, { step: "date", awaiting: "date" });

    await bot.handleUpdate(message("2026-08-20"));

    assert.match(textOf(sent, "sendMessage"), /Choose a category|No categories/);
  });

  it("typed text with no draft gets no reply", async () => {
    const { bot, sent } = startBot(makeApi());

    await bot.handleUpdate(message("hello"));

    assert.deepEqual(sent, []);
  });

  it("an unknown slash command is left alone", async () => {
    const { bot, sent } = startBot(makeApi());

    await bot.handleUpdate(message("/whatever"));

    assert.deepEqual(sent, []);
  });
});
