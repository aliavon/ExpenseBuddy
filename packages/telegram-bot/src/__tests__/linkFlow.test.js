const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { resolveStart, resolveCallback, askMessage, isLinkToken } = require("../linkFlow");
const { readConfig } = require("../config");
const { createApiClient } = require("../apiClient");

const TOKEN = "a".repeat(24);

describe("linkFlow", () => {
  it("stays silent without a well-formed token", async () => {
    const api = { previewLink: async () => ({ ok: true, data: { displayName: "Anna" } }) };
    assert.deepEqual(await resolveStart("", api), { action: "silent" });
    assert.deepEqual(await resolveStart("hello", api), { action: "silent" });
    assert.equal(isLinkToken(TOKEN), true);
  });

  it("opens home when the chat is already linked", async () => {
    const api = {
      getHome: async (chatId) => {
        assert.equal(chatId, 11);
        return { ok: true, data: { todayTotal: 1, thisMonthTotal: 2, lastMonthTotal: 3 } };
      },
    };
    const result = await resolveStart("", api, 11);
    assert.equal(result.action, "home");
    assert.equal(result.data.todayTotal, 1);
  });

  it("asks to confirm when preview succeeds and never includes email", async () => {
    const api = {
      previewLink: async () => ({
        ok: true,
        data: { displayName: "Анна", expiresAt: "2026-08-20T00:00:00.000Z" },
      }),
    };
    const result = await resolveStart(TOKEN, api);
    assert.equal(result.action, "ask");
    assert.equal(result.displayName, "Анна");
    assert.equal(askMessage(result.displayName).includes("@"), false);
  });

  it("treats a failed preview as expired", async () => {
    const api = {
      previewLink: async () => ({
        ok: false,
        error: { code: "TELEGRAM_LINK_INVALID", message: "Invalid" },
      }),
    };
    assert.deepEqual(await resolveStart(TOKEN, api), { action: "expired" });
  });

  it("confirms and rejects via callback data", async () => {
    const api = {
      confirmLink: async ({ token, chatId, username }) => {
        assert.equal(token, TOKEN);
        assert.equal(chatId, 11);
        assert.equal(username, "anna_k");
        return { ok: true, data: { linked: true, username: "anna_k" } };
      },
      rejectLink: async (token) => {
        assert.equal(token, TOKEN);
        return { ok: true, data: { rejected: true } };
      },
    };

    assert.deepEqual(
      await resolveCallback({ data: `y:${TOKEN}`, chatId: 11, username: "anna_k" }, api),
      { action: "linked", username: "anna_k" }
    );
    assert.deepEqual(
      await resolveCallback({ data: `n:${TOKEN}`, chatId: 11, username: "anna_k" }, api),
      { action: "rejected", ok: true }
    );
    assert.deepEqual(
      await resolveCallback({ data: "nope", chatId: 11 }, api),
      { action: "silent" }
    );
  });

  it("returns a failed action when confirm is rejected by the API", async () => {
    const api = {
      confirmLink: async () => ({
        ok: false,
        error: { message: "This Telegram account is already linked to another user" },
      }),
    };
    const result = await resolveCallback(
      { data: `y:${TOKEN}`, chatId: 11, username: null },
      api
    );
    assert.equal(result.action, "failed");
    assert.match(result.message, /already linked/);
  });
});

describe("config", () => {
  it("fails closed without token or secret", () => {
    const config = readConfig({});
    assert.ok(config.errors.length >= 2);
  });

  it("accepts a valid env", () => {
    const config = readConfig({
      TELEGRAM_BOT_TOKEN: "123:abc",
      TELEGRAM_BOT_SECRET: "s".repeat(32),
      TELEGRAM_API_BASE_URL: "http://server:8000/",
    });
    assert.deepEqual(config.errors, []);
    assert.equal(config.apiBaseUrl, "http://server:8000");
  });
});

describe("apiClient", () => {
  it("posts JSON with the bearer secret and maps errors", async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
      calls.push({ url, options });
      return {
        status: 404,
        json: async () => ({
          ok: false,
          error: { code: "TELEGRAM_LINK_INVALID", message: "Invalid" },
        }),
      };
    };
    const api = createApiClient({
      apiBaseUrl: "http://server:8000",
      secret: "s".repeat(32),
      fetchImpl,
    });
    const result = await api.previewLink(TOKEN);
    assert.equal(result.ok, false);
    assert.equal(calls[0].url, "http://server:8000/internal/telegram/link/preview");
    assert.match(calls[0].options.headers.Authorization, /^Bearer /);
    assert.equal(JSON.parse(calls[0].options.body).token, TOKEN);
  });

  it("returns ok data on success", async () => {
    const api = createApiClient({
      apiBaseUrl: "http://server:8000",
      secret: "s".repeat(32),
      fetchImpl: async () => ({
        status: 200,
        json: async () => ({ ok: true, data: { displayName: "Anna" } }),
      }),
    });
    const result = await api.previewLink(TOKEN);
    assert.deepEqual(result, { ok: true, data: { displayName: "Anna" } });
  });
});
