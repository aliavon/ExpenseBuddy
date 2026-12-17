function formatZloty(value) {
  const amount = Number(value || 0);
  return `${amount.toFixed(2)} zł`;
}

function formatHome(data) {
  return [
    `Today: ${formatZloty(data.todayTotal)}`,
    `This month: ${formatZloty(data.thisMonthTotal)}`,
    `Last month: ${formatZloty(data.lastMonthTotal)}`,
  ].join("\n");
}

function formatSummary(data) {
  const recent = (data.recent || []).length
    ? data.recent
        .map(
          (row) =>
            `• ${row.name} · ${row.quantity} ${row.unit} · ${formatZloty(row.price)}`
        )
        .join("\n")
    : "No purchases yet.";
  const categories = (data.categories || []).length
    ? data.categories
        .map((row) => `• ${row.name}: ${formatZloty(row.total)}`)
        .join("\n")
    : "No category totals this month.";
  return `Recent purchases\n${recent}\n\nThis month by category\n${categories}`;
}

function formatIncome(data) {
  return [
    `This month: ${formatZloty(data.thisMonth)}`,
    `Last month: ${formatZloty(data.lastMonth)}`,
  ].join("\n");
}

function formatDraft(draft) {
  const lines = [
    `Date: ${draft.date}`,
    `Category: ${draft.category}`,
    `Item: ${draft.itemName}`,
    `Amount: ${draft.quantity} ${draft.unit} · ${formatZloty(draft.price)} total`,
  ];
  if (draft.note) {
    lines.push(`Note: ${draft.note}`);
  }
  return lines.join("\n");
}

module.exports = {
  formatZloty,
  formatHome,
  formatSummary,
  formatIncome,
  formatDraft,
};
