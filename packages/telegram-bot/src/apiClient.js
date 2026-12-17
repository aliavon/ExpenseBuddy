const { REQUEST_TIMEOUT_MS } = require("./config");

function createApiClient({ apiBaseUrl, secret, fetchImpl = fetch, timeoutMs = REQUEST_TIMEOUT_MS }) {
  async function post(path, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(`${apiBaseUrl}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch (error) {
        payload = null;
      }

      if (!payload || payload.ok !== true) {
        return {
          ok: false,
          status: response.status,
          error: payload?.error || {
            code: "REQUEST_FAILED",
            message: "Request failed",
          },
        };
      }

      return { ok: true, data: payload.data };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        error: {
          code: "NETWORK_ERROR",
          message: error.name === "AbortError" ? "Request timed out" : "Request failed",
        },
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    previewLink(token) {
      return post("/internal/telegram/link/preview", { token });
    },
    confirmLink({ token, chatId, username }) {
      return post("/internal/telegram/link/confirm", { token, chatId, username });
    },
    rejectLink(token) {
      return post("/internal/telegram/link/reject", { token });
    },
    getHome(chatId) {
      return post("/internal/telegram/me/home", { chatId });
    },
    getSummary(chatId) {
      return post("/internal/telegram/me/summary", { chatId });
    },
    getIncome(chatId) {
      return post("/internal/telegram/me/income", { chatId });
    },
    getCategories(chatId, page = 0) {
      return post("/internal/telegram/me/categories", { chatId, page });
    },
    getItems(chatId, category, page = 0) {
      return post("/internal/telegram/me/items", { chatId, category, page });
    },
    getUnits(chatId) {
      return post("/internal/telegram/me/units", { chatId });
    },
    createItem({ chatId, name, category }) {
      return post("/internal/telegram/me/create-item", { chatId, name, category });
    },
    createPurchase(payload) {
      return post("/internal/telegram/me/create-purchase", payload);
    },
  };
}

module.exports = { createApiClient };
