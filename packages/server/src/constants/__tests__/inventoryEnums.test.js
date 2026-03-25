const {
  INVENTORY_MOVEMENT_REASON_VALUES,
  SHOPPING_LIST_ITEM_SOURCE_VALUES,
  SHOPPING_LIST_ITEM_PRIORITY_VALUES,
} = require("../inventoryEnums");

describe("inventoryEnums", () => {
  it("exports stable sets of string values for movement reasons", () => {
    expect([...INVENTORY_MOVEMENT_REASON_VALUES].sort()).toEqual(
      [
        "CONSUMPTION",
        "INITIAL",
        "LIST_CHECKOUT",
        "MANUAL_ADJUST",
        "PURCHASE",
      ].sort()
    );
  });

  it("exports stable sets for shopping list item source", () => {
    expect([...SHOPPING_LIST_ITEM_SOURCE_VALUES].sort()).toEqual(
      ["LOW_STOCK", "MANUAL"].sort()
    );
  });

  it("exports stable sets for shopping list item priority", () => {
    expect([...SHOPPING_LIST_ITEM_PRIORITY_VALUES].sort()).toEqual(
      ["HIGH", "LOW", "MEDIUM"].sort()
    );
  });
});
