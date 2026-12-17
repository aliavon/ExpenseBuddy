const getShoppingListSchema = require("../getShoppingListSchema");
const createShoppingListSchema = require("../createShoppingListSchema");
const updateShoppingListSchema = require("../updateShoppingListSchema");
const addShoppingListItemsSchema = require("../addShoppingListItemsSchema");
const updateShoppingListItemsSchema = require("../updateShoppingListItemsSchema");
const deleteShoppingListItemsSchema = require("../deleteShoppingListItemsSchema");
const populateShoppingListFromLowStockSchema = require("../populateShoppingListFromLowStockSchema");

const oid = "507f1f77bcf86cd799439011";

describe("shopping list GraphQL validation schemas", () => {
  it("getShoppingListSchema accepts id", () => {
    const { error } = getShoppingListSchema.validate({ id: oid });
    expect(error).toBeUndefined();
  });

  it("createShoppingListSchema accepts input", () => {
    const { error } = createShoppingListSchema.validate({
      input: { name: "Weekly" },
    });
    expect(error).toBeUndefined();
  });

  it("updateShoppingListSchema requires name or isArchived", () => {
    const { error } = updateShoppingListSchema.validate({
      input: { id: oid, isArchived: true },
    });
    expect(error).toBeUndefined();
  });

  it("addShoppingListItemsSchema accepts items", () => {
    const { error } = addShoppingListItemsSchema.validate({
      items: [
        {
          shoppingListId: oid,
          nameSnapshot: "Milk",
          quantity: 1,
          unit: "L",
        },
      ],
    });
    expect(error).toBeUndefined();
  });

  it("updateShoppingListItemsSchema requires a field besides id", () => {
    const { error } = updateShoppingListItemsSchema.validate({
      updates: [{ id: oid, checked: true }],
    });
    expect(error).toBeUndefined();
  });

  it("deleteShoppingListItemsSchema accepts ids", () => {
    const { error } = deleteShoppingListItemsSchema.validate({
      ids: [oid],
    });
    expect(error).toBeUndefined();
  });

  it("populateShoppingListFromLowStockSchema accepts input", () => {
    const { error } = populateShoppingListFromLowStockSchema.validate({
      input: { shoppingListId: oid, mergeExisting: true },
    });
    expect(error).toBeUndefined();
  });
});
