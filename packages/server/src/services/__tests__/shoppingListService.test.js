const Currency = require("../../database/schemas/Currency");
const Family = require("../../database/schemas/Family");
const User = require("../../database/schemas/User");
const Item = require("../../database/schemas/Item");
const ShoppingListItem = require("../../database/schemas/ShoppingListItem");
const { SHOPPING_LIST_ITEM_SOURCE } = require("../../constants/inventoryEnums");
const { upsertStockForFamily } = require("../inventoryService");
const {
  createList,
  addItems,
  populateFromLowStock,
} = require("../shoppingListService");

describe("shoppingListService", () => {
  let familyId;
  let userId;
  let itemId;

  beforeEach(async () => {
    const currency = await Currency.create({
      name: "US Dollar",
      code: "USD",
      symbol: "$",
    });
    const user = await User.create({
      firstName: "John",
      lastName: "Doe",
      email: "john.doe@example.com",
      password: "securePassword123",
    });
    const family = await Family.create({
      name: "Test Family",
      ownerId: user._id,
      currency: currency._id,
    });
    const item = await Item.create({
      familyId: family._id,
      name: "Milk",
      category: "Dairy",
    });
    familyId = family._id;
    userId = user._id;
    itemId = item._id;
  });

  it("createList persists list for family", async () => {
    const list = await createList({
      familyId,
      userId,
      name: "Weekend",
    });
    expect(list.name).toBe("Weekend");
    expect(list.familyId.toString()).toBe(familyId.toString());
  });

  it("addItems creates lines scoped to list family", async () => {
    const list = await createList({
      familyId,
      userId,
      name: "Main",
    });
    const rows = await addItems({
      familyId,
      items: [
        {
          shoppingListId: list._id,
          itemId,
          nameSnapshot: "Milk",
          quantity: 2,
          unit: "L",
        },
      ],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe(SHOPPING_LIST_ITEM_SOURCE.MANUAL);
  });

  it("populateFromLowStock skips duplicate item when mergeExisting is false", async () => {
    const list = await createList({
      familyId,
      userId,
      name: "Low",
    });
    await upsertStockForFamily({
      familyId,
      userId,
      itemId,
      unit: "L",
      minThreshold: 5,
      currentQuantity: 2,
    });

    await populateFromLowStock({
      familyId,
      shoppingListId: list._id,
      mergeExisting: false,
    });
    await populateFromLowStock({
      familyId,
      shoppingListId: list._id,
      mergeExisting: false,
    });

    const lines = await ShoppingListItem.find({ shoppingListId: list._id });
    expect(lines).toHaveLength(1);
    expect(lines[0].source).toBe(SHOPPING_LIST_ITEM_SOURCE.LOW_STOCK);
  });

  it("populateFromLowStock merges quantity when mergeExisting is true", async () => {
    const list = await createList({
      familyId,
      userId,
      name: "Low",
    });
    await upsertStockForFamily({
      familyId,
      userId,
      itemId,
      unit: "L",
      minThreshold: 5,
      currentQuantity: 2,
    });

    await populateFromLowStock({
      familyId,
      shoppingListId: list._id,
      mergeExisting: false,
    });
    await populateFromLowStock({
      familyId,
      shoppingListId: list._id,
      mergeExisting: true,
    });

    const lines = await ShoppingListItem.find({ shoppingListId: list._id });
    expect(lines).toHaveLength(1);
    const expectedAdd = Math.max(1, 5 - 2);
    expect(lines[0].quantity).toBe(expectedAdd * 2);
  });
});
