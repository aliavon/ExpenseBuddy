const BTN = {
  menu: "🏠 Menu",
  back: "↩️ Back",
  cancel: "❌ Cancel",
  prev: "◀️ Prev",
  next: "▶️ Next",
  newCategory: "➕ New category",
  today: "📅 Today",
  yesterday: "📆 Yesterday",
  enterDate: "✏️ Enter date",
  addNote: "📝 Add note",
  changeNote: "📝 Change note",
  create: "✅ Create",
  same: "🔁 Same day & category",
  changeCategory: "📂 Change category",
  startOver: "🔄 Start over",
};

function menuRow() {
  return [{ text: BTN.menu, callback_data: "menu" }];
}

function backMenuRow(backData) {
  return [
    { text: BTN.back, callback_data: backData },
    { text: BTN.menu, callback_data: "menu" },
  ];
}

function cancelMenuRow(cancelData) {
  return [
    { text: BTN.cancel, callback_data: cancelData },
    { text: BTN.menu, callback_data: "menu" },
  ];
}

function homeKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "➕ Add purchase", callback_data: "add" }],
      [
        { text: "📊 Summary", callback_data: "sum" },
        { text: "💰 Income", callback_data: "inc" },
      ],
    ],
  };
}

function navKeyboard(prefix, page, hasPrev, hasMore, extraRows = [], backData) {
  const nav = [];
  if (hasPrev) {
    nav.push({ text: BTN.prev, callback_data: `${prefix}:p:${page - 1}` });
  }
  if (hasMore) {
    nav.push({ text: BTN.next, callback_data: `${prefix}:p:${page + 1}` });
  }
  const rows = [...extraRows];
  if (nav.length) {
    rows.push(nav);
  }
  rows.push(backData ? backMenuRow(backData) : menuRow());
  return { inline_keyboard: rows };
}

function pagedChoiceKeyboard(prefix, items, page, hasPrev, hasMore, options = {}) {
  const { newLabel, backData } = options;
  const rows = [];
  for (let i = 0; i < items.length; i += 2) {
    const row = [
      { text: String(items[i]).slice(0, 32), callback_data: `${prefix}:i:${page}:${i}` },
    ];
    if (items[i + 1] != null) {
      row.push({
        text: String(items[i + 1]).slice(0, 32),
        callback_data: `${prefix}:i:${page}:${i + 1}`,
      });
    }
    rows.push(row);
  }
  if (newLabel) {
    rows.push([{ text: newLabel, callback_data: `${prefix}:new` }]);
  }
  return navKeyboard(prefix, page, hasPrev, hasMore, rows, backData);
}

function dateKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: BTN.today, callback_data: "date:today" },
        { text: BTN.yesterday, callback_data: "date:yesterday" },
      ],
      [{ text: BTN.enterDate, callback_data: "date:custom" }],
      menuRow(),
    ],
  };
}

function confirmKeyboard(hasNote = false) {
  return {
    inline_keyboard: [
      [{ text: BTN.create, callback_data: "ok" }],
      [{ text: hasNote ? BTN.changeNote : BTN.addNote, callback_data: "note" }],
      backMenuRow("back:qty"),
    ],
  };
}

function afterAddKeyboard() {
  return {
    inline_keyboard: [
      [{ text: BTN.same, callback_data: "same" }],
      [{ text: BTN.changeCategory, callback_data: "recat" }],
      [{ text: BTN.startOver, callback_data: "again" }],
      menuRow(),
    ],
  };
}

function backToMenuKeyboard() {
  return { inline_keyboard: [menuRow()] };
}

function backMenuKeyboard(backData) {
  return { inline_keyboard: [backMenuRow(backData)] };
}

function cancelMenuKeyboard(cancelData) {
  return { inline_keyboard: [cancelMenuRow(cancelData)] };
}

module.exports = {
  BTN,
  homeKeyboard,
  pagedChoiceKeyboard,
  dateKeyboard,
  confirmKeyboard,
  afterAddKeyboard,
  backToMenuKeyboard,
  backMenuKeyboard,
  cancelMenuKeyboard,
};
