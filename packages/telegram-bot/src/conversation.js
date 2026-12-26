const { formatHome, formatSummary, formatIncome, formatDraft, formatZloty } = require("./format");
const { parsePurchaseLine, parseIsoDate } = require("./parsePurchase");
const {
  homeKeyboard,
  pagedChoiceKeyboard,
  dateKeyboard,
  confirmKeyboard,
  afterAddKeyboard,
  backToMenuKeyboard,
  backMenuKeyboard,
  cancelMenuKeyboard,
  BTN,
} = require("./keyboards");

function qtyPrompt(units) {
  const familyUnits = (units || []).filter(Boolean);
  const known = [...new Set(["pcs", "kg", "l", "g", "ml", ...familyUnits])];
  return [
    "Send one line: quantity, unit, and total price in zł.",
    "",
    "The last number is the total for this line, not the price of 1 unit.",
    "",
    "Examples:",
    "2 pcs 8        → 2 pieces, 8.00 zł in total",
    "5 kg 40        → 5 kg, 40.00 zł in total",
    "4 l 123.3      → 4 litres, 123.30 zł in total",
    "0.5 kg 12,9    → 0.5 kg, 12.90 zł in total",
    "",
    `Units: ${known.join(", ")}`,
  ].join("\n");
}

function resetDraft(session, keep = {}) {
  Object.assign(session, {
    category: keep.category ?? null,
    itemId: null,
    itemName: null,
    quantity: null,
    unit: null,
    price: null,
    date: keep.date ?? null,
    note: "",
    categoryPage: 0,
    itemPage: 0,
    categoryOptions: [],
    itemOptions: [],
    step: null,
    awaiting: null,
  });
}

async function loadHome(api, chatId) {
  const result = await api.getHome(chatId);
  if (!result.ok) {
    return null;
  }
  return {
    text: formatHome(result.data),
    reply_markup: homeKeyboard(),
  };
}

function askDate(session) {
  session.step = "date";
  session.awaiting = null;
  return {
    text: "Choose a day for this purchase.",
    reply_markup: dateKeyboard(),
  };
}

async function showCategories(api, session, chatId, page = 0) {
  const result = await api.getCategories(chatId, page);
  if (!result.ok) {
    return { text: result.error.message, reply_markup: backToMenuKeyboard() };
  }
  session.step = "category";
  session.awaiting = null;
  session.categoryPage = result.data.page;
  session.categoryOptions = result.data.items;
  const keyboard = pagedChoiceKeyboard(
    "cat",
    result.data.items,
    result.data.page,
    result.data.hasPrev,
    result.data.hasMore,
    { newLabel: BTN.newCategory, backData: "back:date" }
  );
  const text = result.data.items.length
    ? "Choose a category. Most used ones are first."
    : "No categories yet. Tap ➕ New category.";
  return { text, reply_markup: keyboard };
}

async function showItems(api, session, chatId, page = 0) {
  const result = await api.getItems(chatId, session.category, page);
  if (!result.ok) {
    return { text: result.error.message, reply_markup: backToMenuKeyboard() };
  }
  session.step = "item";
  session.awaiting = null;
  session.itemPage = result.data.page;
  session.itemOptions = result.data.items;
  const names = result.data.items.map((item) => item.name);
  const keyboard = pagedChoiceKeyboard(
    "item",
    names,
    result.data.page,
    result.data.hasPrev,
    result.data.hasMore,
    { backData: "back:cat" }
  );
  const text = names.length
    ? `Category: ${session.category}\nTap an item, or send a new item name.`
    : `Category: ${session.category}\nNo items yet. Send a new item name.`;
  return { text, reply_markup: keyboard };
}

async function askQuantity(api, session, chatId) {
  const units = await api.getUnits(chatId);
  session.step = "qty";
  session.awaiting = "qty";
  return {
    text: qtyPrompt(units.ok ? units.data.units : ["pcs", "kg", "l", "g", "ml"]),
    reply_markup: backMenuKeyboard("back:item"),
  };
}

function askConfirm(session) {
  session.step = "confirm";
  session.awaiting = null;
  return {
    text: `Check this purchase\n\n${formatDraft(session)}`,
    reply_markup: confirmKeyboard(Boolean(session.note)),
  };
}

function askNote(session) {
  session.step = "confirm";
  session.awaiting = "note";
  return {
    text: session.note
      ? "Send a new note to replace the current one."
      : "Send a note for this purchase.",
    reply_markup: cancelMenuKeyboard("cancel:note"),
  };
}

async function selectItem(api, session, chatId, { name, category }) {
  const result = await api.createItem({
    chatId,
    name,
    category: category || session.category,
  });
  if (!result.ok) {
    return { text: result.error.message, reply_markup: backToMenuKeyboard() };
  }
  session.itemId = result.data.id;
  session.itemName = result.data.name;
  session.category = result.data.category || session.category;
  const next = await askQuantity(api, session, chatId);
  if (result.data.existing) {
    next.text = `Using existing item "${result.data.name}".\n\n${next.text}`;
  }
  return next;
}

async function handleCallback(data, { api, sessions, chatId }) {
  const session = sessions.get(chatId) || {};

  if (data === "menu") {
    sessions.clear(chatId);
    const home = await loadHome(api, chatId);
    return home || { text: "Could not load menu.", reply_markup: backToMenuKeyboard() };
  }

  if (data === "sum") {
    const result = await api.getSummary(chatId);
    if (!result.ok) {
      return { text: result.error.message, reply_markup: backToMenuKeyboard() };
    }
    return { text: formatSummary(result.data), reply_markup: backToMenuKeyboard() };
  }

  if (data === "inc") {
    const result = await api.getIncome(chatId);
    if (!result.ok) {
      return { text: result.error.message, reply_markup: backToMenuKeyboard() };
    }
    return { text: formatIncome(result.data), reply_markup: backToMenuKeyboard() };
  }

  if (data === "add" || data === "again") {
    resetDraft(session);
    const next = askDate(session);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "same") {
    if (!session.category || !session.date) {
      resetDraft(session);
      const next = askDate(session);
      sessions.set(chatId, session);
      return next;
    }
    resetDraft(session, { category: session.category, date: session.date });
    const next = await showItems(api, session, chatId, 0);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "recat") {
    if (!session.date) {
      resetDraft(session);
      const next = askDate(session);
      sessions.set(chatId, session);
      return next;
    }
    resetDraft(session, { date: session.date });
    const next = await showCategories(api, session, chatId, 0);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "back:date" || data === "cancel:date") {
    const next = askDate(session);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "back:cat" || data === "cancel:cat") {
    const next = await showCategories(api, session, chatId, session.categoryPage || 0);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "back:item") {
    const next = await showItems(api, session, chatId, session.itemPage || 0);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "back:qty") {
    const next = await askQuantity(api, session, chatId);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "cancel:note") {
    const next = askConfirm(session);
    sessions.set(chatId, session);
    return next;
  }

  const catPage = data.match(/^cat:p:(\d+)$/);
  if (catPage) {
    const next = await showCategories(api, session, chatId, Number(catPage[1]));
    sessions.set(chatId, session);
    return next;
  }

  const catItem = data.match(/^cat:i:(\d+):(\d+)$/);
  if (catItem) {
    const page = Number(catItem[1]);
    const index = Number(catItem[2]);
    if (page !== session.categoryPage) {
      await showCategories(api, session, chatId, page);
    }
    const category = session.categoryOptions?.[index];
    if (!category) {
      const next = await showCategories(api, session, chatId, session.categoryPage || 0);
      sessions.set(chatId, session);
      return next;
    }
    session.category = category;
    const next = await showItems(api, session, chatId, 0);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "cat:new") {
    session.step = "category";
    session.awaiting = "category";
    sessions.set(chatId, session);
    return {
      text: "Send the new category name.",
      reply_markup: cancelMenuKeyboard("cancel:cat"),
    };
  }

  const itemPage = data.match(/^item:p:(\d+)$/);
  if (itemPage) {
    const next = await showItems(api, session, chatId, Number(itemPage[1]));
    sessions.set(chatId, session);
    return next;
  }

  const itemChoice = data.match(/^item:i:(\d+):(\d+)$/);
  if (itemChoice) {
    const page = Number(itemChoice[1]);
    const index = Number(itemChoice[2]);
    if (page !== session.itemPage) {
      await showItems(api, session, chatId, page);
    }
    const item = session.itemOptions?.[index];
    if (!item) {
      const next = await showItems(api, session, chatId, session.itemPage || 0);
      sessions.set(chatId, session);
      return next;
    }
    const next = await selectItem(api, session, chatId, {
      name: item.name,
      category: session.category,
    });
    sessions.set(chatId, session);
    return next;
  }

  if (data === "date:today" || data === "date:yesterday") {
    const home = await api.getHome(chatId);
    if (!home.ok) {
      return { text: home.error.message, reply_markup: backToMenuKeyboard() };
    }
    session.date = data === "date:today" ? home.data.todayIso : home.data.yesterdayIso;
    const next = await showCategories(api, session, chatId, 0);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "date:custom") {
    session.step = "date";
    session.awaiting = "date";
    sessions.set(chatId, session);
    return {
      text: "Send the date as YYYY-MM-DD, for example 2026-08-20.",
      reply_markup: cancelMenuKeyboard("cancel:date"),
    };
  }

  if (data === "note") {
    const next = askNote(session);
    sessions.set(chatId, session);
    return next;
  }

  if (data === "ok") {
    // Only a draft waiting on the check screen is created. The step is taken for the duration
    // of the request, so a second press (a stale Create button, a double tap) finds nothing
    // to confirm.
    if (session.step !== "confirm") {
      return {
        text: "This purchase is already handled. Start a new one from the menu.",
        reply_markup: backToMenuKeyboard(),
      };
    }
    session.step = "creating";
    sessions.set(chatId, session);
    const result = await api.createPurchase({
      chatId,
      itemId: session.itemId,
      quantity: session.quantity,
      unit: session.unit,
      price: session.price,
      date: session.date,
      note: session.note || "",
    });
    if (!result.ok) {
      session.step = "confirm";
      sessions.set(chatId, session);
      return { text: result.error.message, reply_markup: backToMenuKeyboard() };
    }
    // the day and category stay for "Same day & category"; the rest of the draft goes
    resetDraft(session, { category: session.category, date: session.date });
    session.step = "done";
    sessions.set(chatId, session);
    const stockNote = result.data.inventoryError
      ? [`Stock was not updated: ${result.data.inventoryError}`, ""]
      : [];
    return {
      text: [
        `Added ${result.data.itemName} · ${result.data.quantity} ${result.data.unit} · ${formatZloty(result.data.price)}`,
        ...stockNote,
        "",
        "Add another purchase?",
      ].join("\n"),
      reply_markup: afterAddKeyboard(),
    };
  }

  return null;
}

async function handleText(text, { api, sessions, chatId }) {
  const session = sessions.get(chatId);
  if (!session) {
    return null;
  }

  const canTypeItem = session.step === "item" && session.awaiting == null;
  const canTypeDate = session.step === "date" && session.awaiting == null;
  if (!session.awaiting && !canTypeItem && !canTypeDate) {
    return null;
  }

  const value = String(text || "").trim();
  if (!value) {
    return { text: "Please send a non-empty value.", reply_markup: backToMenuKeyboard() };
  }

  if (session.awaiting === "category") {
    session.category = value;
    const next = await showItems(api, session, chatId, 0);
    sessions.set(chatId, session);
    return next;
  }

  if (session.awaiting === "item" || canTypeItem) {
    const next = await selectItem(api, session, chatId, {
      name: value,
      category: session.category,
    });
    sessions.set(chatId, session);
    return next;
  }

  if (session.awaiting === "qty") {
    const parsed = parsePurchaseLine(value);
    if (!parsed) {
      const units = await api.getUnits(chatId);
      return {
        text: `Could not read that.\n\n${qtyPrompt(units.ok ? units.data.units : ["pcs", "kg", "l", "g", "ml"])}`,
        reply_markup: backMenuKeyboard("back:item"),
      };
    }
    session.quantity = parsed.quantity;
    session.unit = parsed.unit;
    session.price = parsed.price;
    const next = askConfirm(session);
    sessions.set(chatId, session);
    return next;
  }

  if (session.awaiting === "date" || canTypeDate) {
    const iso = parseIsoDate(value);
    if (!iso) {
      return {
        text: "Use YYYY-MM-DD, for example 2026-08-20.",
        reply_markup: session.awaiting === "date"
          ? cancelMenuKeyboard("cancel:date")
          : dateKeyboard(),
      };
    }
    session.date = iso;
    const next = await showCategories(api, session, chatId, 0);
    sessions.set(chatId, session);
    return next;
  }

  if (session.awaiting === "note") {
    session.note = value;
    const next = askConfirm(session);
    sessions.set(chatId, session);
    return next;
  }

  return null;
}

module.exports = {
  loadHome,
  handleCallback,
  handleText,
};
