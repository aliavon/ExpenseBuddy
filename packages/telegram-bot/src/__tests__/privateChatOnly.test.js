const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { Bot } = require("grammy");
const { privateChatOnly } = require("../privateChatOnly");
const { createBot } = require("../bot");

function fakeCtx({ chatType, text, callback } = {}) {
  const calls = { replies: [], answers: [] };
  return {
    calls,
    chat: chatType ? { id: 5, type: chatType } : undefined,
    message: text ? { text } : undefined,
    callbackQuery: callback ? { data: callback } : undefined,
    reply: async (message) => calls.replies.push(message),
    answerCallbackQuery: async (options) => calls.answers.push(options),
  };
}

async function run(middleware, ctx) {
  let reachedHandler = false;
  await middleware(ctx, async () => {
    reachedHandler = true;
  });
  return reachedHandler;
}

describe("privateChatOnly", () => {
  it("lets a private chat through untouched", async () => {
    const ctx = fakeCtx({ chatType: "private", text: "hello" });

    assert.equal(await run(privateChatOnly(), ctx), true);
    assert.deepEqual(ctx.calls.replies, []);
    assert.deepEqual(ctx.calls.answers, []);
  });

  for (const chatType of ["group", "supergroup", "channel"]) {
    it(`refuses a ${chatType} message and reaches no handler`, async () => {
      const ctx = fakeCtx({ chatType, text: "/start" });

      assert.equal(await run(privateChatOnly(), ctx), false);
      assert.equal(ctx.calls.replies.length, 1);
      assert.match(ctx.calls.replies[0], /private chat/i);
    });
  }

  it("answers a callback from a group with an alert and reaches no handler", async () => {
    const ctx = fakeCtx({ chatType: "supergroup", callback: "sum" });

    assert.equal(await run(privateChatOnly(), ctx), false);
    assert.equal(ctx.calls.answers.length, 1);
    assert.equal(ctx.calls.answers[0].show_alert, true);
    assert.deepEqual(ctx.calls.replies, []);
  });

  it("refuses a busy group once per cooldown, not for every message", async () => {
    let now = 1_000_000;
    const middleware = privateChatOnly({ cooldownMs: 60_000, now: () => now });
    const first = fakeCtx({ chatType: "group", text: "a" });
    const second = fakeCtx({ chatType: "group", text: "b" });
    const later = fakeCtx({ chatType: "group", text: "c" });

    await run(middleware, first);
    await run(middleware, second);
    now += 61_000;
    await run(middleware, later);

    assert.equal(first.calls.replies.length, 1);
    assert.equal(second.calls.replies.length, 0);
    assert.equal(later.calls.replies.length, 1);
  });

  it("drops an update that has no chat without replying", async () => {
    const ctx = fakeCtx({});

    assert.equal(await run(privateChatOnly(), ctx), false);
    assert.deepEqual(ctx.calls.replies, []);
  });
});

describe("createBot wiring", () => {
  function update(chatType, text) {
    return {
      update_id: 1,
      message: {
        message_id: 1,
        date: 1,
        chat: { id: 5, type: chatType },
        from: { id: 9, is_bot: false, first_name: "T" },
        text,
        entities: text.startsWith("/")
          ? [{ type: "bot_command", offset: 0, length: text.length }]
          : undefined,
      },
    };
  }

  async function sendUpdate(chatType, text) {
    const sent = [];
    let apiCalls = 0;
    const api = new Proxy(
      {},
      {
        get: () => async () => {
          apiCalls += 1;
          return { ok: false, error: { message: "x" } };
        },
      }
    );
    const bot = createBot({ token: "123:abc", api });
    bot.botInfo = { id: 1, is_bot: true, first_name: "B", username: "b" };
    bot.api.config.use(async (prev, method, payload) => {
      sent.push({ method, payload });
      return { ok: true, result: true };
    });
    await bot.handleUpdate(update(chatType, text));
    return { sent, apiCalls };
  }

  it("a group /start gets the refusal and never touches the server API", async () => {
    const { sent, apiCalls } = await sendUpdate("supergroup", "/start abc");

    assert.equal(apiCalls, 0);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].method, "sendMessage");
    assert.match(sent[0].payload.text, /private chat/i);
  });

  it("a private /start still reaches the start handler", async () => {
    const { apiCalls } = await sendUpdate("private", "/start");

    assert.ok(apiCalls > 0);
  });
});

describe("Bot import sanity", () => {
  it("grammy is installed", () => {
    assert.equal(typeof Bot, "function");
  });
});
