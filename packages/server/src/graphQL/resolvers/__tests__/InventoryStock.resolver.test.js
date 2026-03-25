const InventoryStockResolver = require("../InventoryStock");

describe("InventoryStock field resolvers", () => {
  describe("isLowStock", () => {
    it("is true when current equals min threshold", () => {
      expect(
        InventoryStockResolver.isLowStock({
          currentQuantity: 3,
          minThreshold: 3,
        })
      ).toBe(true);
    });

    it("is false when strictly above threshold", () => {
      expect(
        InventoryStockResolver.isLowStock({
          currentQuantity: 3.01,
          minThreshold: 3,
        })
      ).toBe(false);
    });
  });
});
