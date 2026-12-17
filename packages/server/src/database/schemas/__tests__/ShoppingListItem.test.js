const ShoppingListItem = require("../ShoppingListItem");
const ShoppingList = require("../ShoppingList");
const Item = require("../Item");
const Family = require("../Family");
const User = require("../User");
const Currency = require("../Currency");
const {
  SHOPPING_LIST_ITEM_PRIORITY,
  SHOPPING_LIST_ITEM_SOURCE,
} = require("../../../constants/inventoryEnums");

describe("ShoppingListItem Schema", () => {
  let testFamily;
  let testUser;
  let testList;
  let testItem;

  beforeEach(async () => {
    const testCurrency = await Currency.create({
      name: "US Dollar",
      code: "USD",
      symbol: "$",
    });

    testUser = await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.doe@example.com",
      password: "securePassword123",
    });

    testFamily = await Family.create({
      name: "Test Family",
      ownerId: testUser._id,
      currency: testCurrency._id,
    });

    testList = await ShoppingList.create({
      familyId: testFamily._id,
      name: "Groceries",
      createdByUserId: testUser._id,
    });

    testItem = await Item.create({
      familyId: testFamily._id,
      name: "Apples",
      category: "Fruit",
    });
  });

  it("should create item with catalog ref and defaults", async () => {
    const row = await ShoppingListItem.create({
      shoppingListId: testList._id,
      itemId: testItem._id,
      nameSnapshot: "Apples",
      quantity: 2,
      unit: "kg",
    });

    expect(row.priority).toBe(SHOPPING_LIST_ITEM_PRIORITY.MEDIUM);
    expect(row.source).toBe(SHOPPING_LIST_ITEM_SOURCE.MANUAL);
    expect(row.checked).toBe(false);
  });

  it("should create free-text line without itemId", async () => {
    const row = await ShoppingListItem.create({
      shoppingListId: testList._id,
      nameSnapshot: "Random brand",
      quantity: 1,
      unit: "pc",
      source: SHOPPING_LIST_ITEM_SOURCE.LOW_STOCK,
      priority: SHOPPING_LIST_ITEM_PRIORITY.HIGH,
    });

    expect(row.itemId).toBeNull();
    expect(row.source).toBe(SHOPPING_LIST_ITEM_SOURCE.LOW_STOCK);
  });
});
