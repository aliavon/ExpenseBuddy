const LINE_PATTERN = /^\s*(\d+(?:[.,]\d+)?)\s+(\S+)\s+(\d+(?:[.,]\d+)?)\s*$/;

function parseNumber(value) {
  return Number(String(value).replace(",", "."));
}

function parsePurchaseLine(text) {
  const match = LINE_PATTERN.exec(String(text || ""));
  if (!match) {
    return null;
  }
  const quantity = parseNumber(match[1]);
  const unit = match[2];
  const price = parseNumber(match[3]);
  if (!(quantity > 0) || !(price > 0) || !unit) {
    return null;
  }
  return { quantity, unit, price };
}

function parseIsoDate(text) {
  const value = String(text || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [year, month, day] = value.split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return value;
}

module.exports = {
  parsePurchaseLine,
  parseIsoDate,
};
