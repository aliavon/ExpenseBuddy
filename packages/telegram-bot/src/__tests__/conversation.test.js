const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { parsePurchaseLine, parseIsoDate } = require("../parsePurchase");
const { formatHome, formatZloty } = require("../format");
const { createSessionStore } = require("../sessionStore");
const { handleCallback, handleText } = require("../conversation");

describe("parsePurchaseLine", () => {
  it("parses total-price lines with dot or comma", () => {
    assert.deepEqual(parsePurchaseLine("2 pcs 8"), {
      quantity: 2,
      unit: "pcs",
      price: 8,
    });
    assert.deepEqual(parsePurchaseLine("5 kg 40"), {
      quantity: 5,
      unit: "kg",
      price: 40,
    });
    assert.deepEqual(parsePurchaseLine("4 l 123.3"), {
      quantity: 4,
      unit: "l",
      price: 123.3,
    });
    assert.deepEqual(parsePurchaseLine("2 pcs 39,9"), {
      quantity: 2,
      unit: "pcs",
      price: 39.9,
    });
  });

  it("rejects invalid lines", () => {
    assert.equal(parsePurchaseLine("2 8"), null);
    assert.equal(parsePurchaseLine("bread"), null);
    assert.equal(parsePurchaseLine("0 pcs 8"), null);
  });
});

describe("parseIsoDate", () => {
  it("accepts a real YYYY-MM-DD date", () => {
    assert.equal(parseIsoDate("2026-08-20"), "2026-08-20");
  });

  it("rejects impossible dates", () => {
    assert.equal(parseIsoDate("2026-13-01"), null);
    assert.equal(parseIsoDate("20.08.2026"), null);
  });
});

describe("formatHome", () => {
  it("formats zł totals", () => {
    assert.equal(formatZloty(8), "8.00 zł");
    assert.match(
      formatHome({ todayTotal: 42.5, thisMonthTotal: 890, lastMonthTotal: 1020 }),
      /Today: 42.50 zł/
    );
  });
});

describe("conversation", () => {
  it("asks for a valid qty line again when parsing fails", async () => {
    const sessions = createSessionStore();
    sessions.set(11, { awaiting: "qty", step: "qty" });
    const api = {
      getUnits: async () => ({ ok: true, data: { units: ["g", "kg", "l", "ml"] } }),
    };
    const result = await handleText("nope", { api, sessions, chatId: 11 });
    assert.match(result.text, /Could not read that/);
    assert.match(result.text, /2 pcs 8/);
    assert.match(result.text, /Units: pcs/);
    assert.equal(sessions.get(11).awaiting, "qty");
  });

  it("stores a parsed total price and shows the check screen", async () => {
    const sessions = createSessionStore();
    sessions.set(11, {
      awaiting: "qty",
      step: "qty",
      category: "Food",
      itemName: "Bread",
      date: "2026-08-20",
    });
    const result = await handleText("2 pcs 8", {
      api: {},
      sessions,
      chatId: 11,
    });
    const session = sessions.get(11);
    assert.equal(session.quantity, 2);
    assert.equal(session.unit, "pcs");
    assert.equal(session.price, 8);
    assert.equal(session.step, "confirm");
    assert.match(result.text, /Check this purchase/);
    assert.match(result.text, /8.00 zł/);
    const texts = result.reply_markup.inline_keyboard.flat().map((btn) => btn.text);
    assert.ok(texts.includes("✅ Create"));
    assert.ok(texts.includes("📝 Add note"));
    assert.ok(texts.includes("↩️ Back"));
    assert.ok(texts.includes("🏠 Menu"));
  });

  it("starts add purchase from the date step", async () => {
    const sessions = createSessionStore();
    const result = await handleCallback("add", { api: {}, sessions, chatId: 11 });
    assert.equal(sessions.get(11).step, "date");
    assert.match(result.text, /Choose a day/);
    const texts = result.reply_markup.inline_keyboard.flat().map((btn) => btn.text);
    assert.ok(texts.includes("📅 Today"));
    assert.ok(texts.includes("🏠 Menu"));
  });

  it("accepts a typed item name without a New item button", async () => {
    const sessions = createSessionStore();
    sessions.set(11, { step: "item", category: "Food", awaiting: null });
    const api = {
      createItem: async (payload) => {
        assert.equal(payload.name, "Milk");
        return { ok: true, data: { id: "i1", name: "Milk", category: "Food" } };
      },
      getUnits: async () => ({ ok: true, data: { units: ["pcs"] } }),
    };
    const result = await handleText("Milk", { api, sessions, chatId: 11 });
    assert.equal(sessions.get(11).itemName, "Milk");
    assert.equal(sessions.get(11).awaiting, "qty");
    assert.match(result.text, /2 pcs 8/);
    const texts = result.reply_markup.inline_keyboard.flat().map((btn) => btn.text);
    assert.ok(texts.includes("↩️ Back"));
    assert.ok(!texts.some((text) => /new item/i.test(text)));
  });

  it("returns to category list when new-category input is cancelled", async () => {
    const sessions = createSessionStore();
    sessions.set(11, { step: "category", awaiting: "category", date: "2026-08-20" });
    const api = {
      getCategories: async () => ({
        ok: true,
        data: { items: ["Food"], page: 0, hasPrev: false, hasMore: false },
      }),
    };
    const result = await handleCallback("cancel:cat", { api, sessions, chatId: 11 });
    assert.equal(sessions.get(11).awaiting, null);
    assert.equal(sessions.get(11).step, "category");
    assert.match(result.text, /Choose a category/);
    const texts = result.reply_markup.inline_keyboard.flat().map((btn) => btn.text);
    assert.ok(texts.includes("❌ Cancel") === false);
    assert.ok(texts.includes("➕ New category"));
  });

  it("creates a purchase on Add", async () => {
    const sessions = createSessionStore();
    sessions.set(11, {
      itemId: "item1",
      itemName: "Bread",
      quantity: 2,
      unit: "pcs",
      price: 8,
      date: "2026-08-20",
      note: "",
      step: "confirm",
    });
    const api = {
      createPurchase: async (payload) => {
        assert.equal(payload.price, 8);
        assert.equal(payload.discount, undefined);
        return {
          ok: true,
          data: { itemName: "Bread", quantity: 2, unit: "pcs", price: 8 },
        };
      },
    };
    const result = await handleCallback("ok", { api, sessions, chatId: 11 });
    assert.match(result.text, /Added Bread/);
    assert.match(result.text, /8.00 zł/);
    const texts = result.reply_markup.inline_keyboard.flat().map((btn) => btn.text);
    assert.ok(texts.includes("🔁 Same day & category"));
    assert.ok(texts.includes("📂 Change category"));
    assert.ok(texts.includes("🔄 Start over"));
    assert.ok(texts.includes("🏠 Menu"));
  });
});

describe("confirming a purchase", () => {
  function readyDraft(sessions) {
    sessions.set(11, {
      itemId: "item1",
      itemName: "Bread",
      category: "Food",
      quantity: 2,
      unit: "pcs",
      price: 8,
      date: "2026-08-20",
      note: "",
      step: "confirm",
      awaiting: null,
    });
  }

  function countingApi() {
    const created = [];
    return {
      created,
      createPurchase: async (payload) => {
        created.push(payload);
        return {
          ok: true,
          data: { itemName: "Bread", quantity: 2, unit: "pcs", price: 8 },
        };
      },
    };
  }

  it("pressing Create twice creates one purchase", async () => {
    const sessions = createSessionStore();
    readyDraft(sessions);
    const api = countingApi();

    const first = await handleCallback("ok", { api, sessions, chatId: 11 });
    const second = await handleCallback("ok", { api, sessions, chatId: 11 });

    assert.equal(api.created.length, 1);
    assert.match(first.text, /Added Bread/);
    assert.doesNotMatch(second.text, /Added Bread/);
  });

  it("two Create presses in flight at once create one purchase", async () => {
    const sessions = createSessionStore();
    readyDraft(sessions);
    const api = countingApi();
    const slow = api.createPurchase;
    api.createPurchase = async (payload) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return slow(payload);
    };

    await Promise.all([
      handleCallback("ok", { api, sessions, chatId: 11 }),
      handleCallback("ok", { api, sessions, chatId: 11 }),
    ]);

    assert.equal(api.created.length, 1);
  });

  it("Create outside the confirm step creates nothing", async () => {
    for (const step of ["date", "category", "item", "qty", "done", null]) {
      const sessions = createSessionStore();
      readyDraft(sessions);
      sessions.get(11).step = step;
      const api = countingApi();

      await handleCallback("ok", { api, sessions, chatId: 11 });

      assert.equal(api.created.length, 0, `step ${step}`);
    }
  });

  it("Create with no session creates nothing", async () => {
    const api = countingApi();

    await handleCallback("ok", { api, sessions: createSessionStore(), chatId: 11 });

    assert.equal(api.created.length, 0);
  });

  it("clears the draft after success but keeps the day and category for Same day", async () => {
    const sessions = createSessionStore();
    readyDraft(sessions);

    await handleCallback("ok", { api: countingApi(), sessions, chatId: 11 });

    const session = sessions.get(11);
    assert.equal(session.itemId, null);
    assert.equal(session.quantity, null);
    assert.equal(session.price, null);
    assert.equal(session.category, "Food");
    assert.equal(session.date, "2026-08-20");
  });

  it("tells the user when the purchase was saved but stock was not updated", async () => {
    const sessions = createSessionStore();
    readyDraft(sessions);
    const api = {
      createPurchase: async () => ({
        ok: true,
        data: {
          itemName: "Bread",
          quantity: 2,
          unit: "pcs",
          price: 8,
          inventoryApplied: false,
          inventoryError: "Unit does not match the stock unit",
        },
      }),
    };

    const result = await handleCallback("ok", { api, sessions, chatId: 11 });

    assert.match(result.text, /Added Bread/);
    assert.match(result.text, /Stock was not updated: Unit does not match/);
  });

  it("a failed create leaves the draft on the confirm step so Create can be retried", async () => {
    const sessions = createSessionStore();
    readyDraft(sessions);
    let calls = 0;
    const api = {
      createPurchase: async () => {
        calls += 1;
        return calls === 1
          ? { ok: false, error: { message: "server down" } }
          : { ok: true, data: { itemName: "Bread", quantity: 2, unit: "pcs", price: 8 } };
      },
    };

    const failed = await handleCallback("ok", { api, sessions, chatId: 11 });
    const retried = await handleCallback("ok", { api, sessions, chatId: 11 });

    assert.equal(failed.text, "server down");
    assert.match(retried.text, /Added Bread/);
    assert.equal(calls, 2);
  });
});
