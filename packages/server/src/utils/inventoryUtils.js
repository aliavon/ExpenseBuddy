function isLowStock(currentQuantity, minThreshold) {
  return currentQuantity <= minThreshold;
}

function suggestedQuantityFromLowStock(current, min) {
  return Math.max(1, min - current);
}

function assertSameUnit(stockUnit, purchaseUnit) {
  const s = String(stockUnit).trim();
  const p = String(purchaseUnit).trim();
  if (s !== p) {
    throw new Error(
      `Unit mismatch: inventory unit is "${s}" but purchase unit is "${p}"`
    );
  }
}

module.exports = {
  isLowStock,
  suggestedQuantityFromLowStock,
  assertSameUnit,
};
