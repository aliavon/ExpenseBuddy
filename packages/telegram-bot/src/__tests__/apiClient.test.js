const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { createApiClient } = require("../apiClient");

function clientWith(respond) {
  const requests = [];
  const fetchImpl = async (url, init) => {
    requests.push({ url, init, body: JSON.parse(init.body) });
    return respond(url, init);
  };
  const client = createApiClient({ apiBaseUrl: "http://server", secret: "s3cret", fetchImpl, timeoutMs: 50 });
  return { client, requests };
}

const ok = (data) => ({ json: async () => ({ ok: true, data }), status: 200 });

// One row per client method: the route it posts to and the body the server receives.
const METHODS = [
  ["previewLink", ["tok"], "/internal/telegram/link/preview", { token: "tok" }],
  ["confirmLink", [{ token: "tok", chatId: 5, username: "u" }], "/internal/telegram/link/confirm", { token: "tok", chatId: 5, username: "u" }],
  ["rejectLink", ["tok"], "/internal/telegram/link/reject", { token: "tok" }],
  ["getHome", [5], "/internal/telegram/me/home", { chatId: 5 }],
  ["getSummary", [5], "/internal/telegram/me/summary", { chatId: 5 }],
  ["getIncome", [5], "/internal/telegram/me/income", { chatId: 5 }],
  ["getCategories", [5, 2], "/internal/telegram/me/categories", { chatId: 5, page: 2 }],
  ["getItems", [5, "Dairy", 1], "/internal/telegram/me/items", { chatId: 5, category: "Dairy", page: 1 }],
  ["getUnits", [5], "/internal/telegram/me/units", { chatId: 5 }],
  ["createItem", [{ chatId: 5, name: "Milk", category: "Dairy" }], "/internal/telegram/me/create-item", { chatId: 5, name: "Milk", category: "Dairy" }],
  ["createPurchase", [{ chatId: 5, itemId: "i1" }], "/internal/telegram/me/create-purchase", { chatId: 5, itemId: "i1" }],
];

describe("api client", () => {
  for (const [method, args, path, body] of METHODS) {
    it(`${method} posts ${path} with the bot secret`, async () => {
      const { client, requests } = clientWith(() => ok({ fine: true }));

      const result = await client[method](...args);

      assert.deepEqual(result, { ok: true, data: { fine: true } });
      assert.equal(requests[0].url, `http://server${path}`);
      assert.equal(requests[0].init.method, "POST");
      assert.equal(requests[0].init.headers.Authorization, "Bearer s3cret");
      assert.deepEqual(requests[0].body, body);
    });
  }

  it("passes the server's error through with its status", async () => {
    const { client } = clientWith(() => ({
      status: 404,
      json: async () => ({ ok: false, error: { code: "TELEGRAM_NOT_LINKED", message: "Telegram is not linked" } }),
    }));

    const result = await client.getHome(5);

    assert.deepEqual(result, {
      ok: false,
      status: 404,
      error: { code: "TELEGRAM_NOT_LINKED", message: "Telegram is not linked" },
    });
  });

  it("reports a body that is not JSON as a failed request", async () => {
    const { client } = clientWith(() => ({
      status: 502,
      json: async () => {
        throw new Error("not json");
      },
    }));

    const result = await client.getHome(5);

    assert.equal(result.ok, false);
    assert.equal(result.status, 502);
    assert.equal(result.error.code, "REQUEST_FAILED");
  });

  it("reports an unreachable server as a network error", async () => {
    const { client } = clientWith(() => {
      throw new Error("ECONNREFUSED");
    });

    const result = await client.getHome(5);

    assert.deepEqual(result, {
      ok: false,
      status: 0,
      error: { code: "NETWORK_ERROR", message: "Request failed" },
    });
  });

  it("gives up on a server that does not answer in time", async () => {
    const fetchImpl = (url, { signal }) =>
      new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => {
          const error = new Error("aborted");
          error.name = "AbortError";
          reject(error);
        });
      });
    const client = createApiClient({ apiBaseUrl: "http://server", secret: "s", fetchImpl, timeoutMs: 20 });

    const result = await client.getHome(5);

    assert.equal(result.error.message, "Request timed out");
  });
});
