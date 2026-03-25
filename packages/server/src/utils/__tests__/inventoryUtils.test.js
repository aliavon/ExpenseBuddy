const {
  isLowStock,
  suggestedQuantityFromLowStock,
  assertSameUnit,
} = require("../inventoryUtils");

describe("isLowStock", () => {
  it("is true when quantity is strictly below threshold", () => {
    expect(isLowStock(2, 5)).toBe(true);
  });

  it("is true at boundary current === min (inclusive low-stock)", () => {
    expect(isLowStock(5, 5)).toBe(true);
  });

  it("is false when above threshold", () => {
    expect(isLowStock(5.01, 5)).toBe(false);
  });
});

describe("suggestedQuantityFromLowStock", () => {
  it("returns min - current when that is >= 1", () => {
    expect(suggestedQuantityFromLowStock(2, 5)).toBe(3);
  });

  it("returns at least 1 when already at or above min", () => {
    expect(suggestedQuantityFromLowStock(5, 5)).toBe(1);
    expect(suggestedQuantityFromLowStock(10, 5)).toBe(1);
  });

  it("preserves fractional delta when > 1", () => {
    expect(suggestedQuantityFromLowStock(1.5, 4)).toBe(2.5);
  });
});

describe("assertSameUnit", () => {
  it("does not throw when units match", () => {
    expect(() => assertSameUnit("kg", "kg")).not.toThrow();
  });

  it("ignores surrounding whitespace", () => {
    expect(() => assertSameUnit("  kg ", "kg")).not.toThrow();
  });

  it("throws a clear error when units differ", () => {
    expect(() => assertSameUnit("kg", "lb")).toThrow(
      /Unit mismatch: inventory unit is "kg" but purchase unit is "lb"/
    );
  });
});
