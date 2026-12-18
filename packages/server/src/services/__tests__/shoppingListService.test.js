const Currency = require("../../database/schemas/Currency");
const Family = require("../../database/schemas/Family");
const User = require("../../database/schemas/User");
const Item = require("../../database/schemas/Item");
const ShoppingListItem = require("../../database/schemas/ShoppingListItem");
const { SHOPPING_LIST_ITEM_SOURCE } = require("../../constants/inventoryEnums");
const ShoppingList = require("../../database/schemas/ShoppingList");
const ERROR_CODES = require("../../constants/errorCodes");
const { upsertStockForFamily } = require("../inventoryService");
const {
  createList,
  addItems,
  populateFromLowStock,
  updateList,
  deleteList,
  updateItems,
  deleteItems,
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
  describe("archived lists", () => {
    let list;
    let line;

    beforeEach(async () => {
      list = await createList({ familyId, userId, name: "Old" });
      [line] = await addItems({
        familyId,
        items: [
          {
            shoppingListId: list._id,
            itemId,
            nameSnapshot: "Milk",
            quantity: 1,
            unit: "L",
          },
        ],
      });
      await updateList({ familyId, id: list._id, isArchived: true });
    });

    it("rejects adding, populating, updating and deleting lines", async () => {
      const archived = { code: ERROR_CODES.SHOPPING_LIST_ARCHIVED };

      await expect(
        addItems({
          familyId,
          items: [
            {
              shoppingListId: list._id,
              nameSnapshot: "Eggs",
              quantity: 1,
              unit: "pcs",
            },
          ],
        })
      ).rejects.toMatchObject(archived);
      await expect(
        populateFromLowStock({ familyId, shoppingListId: list._id })
      ).rejects.toMatchObject(archived);
      await expect(
        updateItems({
          familyId,
          updates: [{ id: line._id, checked: true }],
        })
      ).rejects.toMatchObject(archived);
      await expect(
        deleteItems({ familyId, ids: [line._id] })
      ).rejects.toMatchObject(archived);

      const stored = await ShoppingListItem.find({ shoppingListId: list._id });
      expect(stored).toHaveLength(1);
      expect(stored[0].checked).toBe(false);
    });

    it("rejects renaming while it stays archived", async () => {
      await expect(
        updateList({ familyId, id: list._id, name: "Renamed" })
      ).rejects.toMatchObject({ code: ERROR_CODES.SHOPPING_LIST_ARCHIVED });
    });

    it("can be un-archived, after which edits succeed", async () => {
      const restored = await updateList({
        familyId,
        id: list._id,
        isArchived: false,
      });
      expect(restored.isArchived).toBe(false);

      const [updated] = await updateItems({
        familyId,
        updates: [{ id: line._id, quantity: 4 }],
      });
      expect(updated.quantity).toBe(4);
    });

    it("can still be deleted", async () => {
      await expect(deleteList({ familyId, id: list._id })).resolves.toBe(true);
      expect(await ShoppingList.countDocuments({ _id: list._id })).toBe(0);
      expect(
        await ShoppingListItem.countDocuments({ shoppingListId: list._id })
      ).toBe(0);
    });
  });

  describe("atomicity and error codes", () => {
    it("addItems leaves no lines from a call whose later row fails", async () => {
      const list = await createList({ familyId, userId, name: "Batch" });

      await expect(
        addItems({
          familyId,
          items: [
            {
              shoppingListId: list._id,
              nameSnapshot: "Bread",
              quantity: 1,
              unit: "pcs",
            },
            {
              shoppingListId: list._id,
              itemId: new (require("mongoose").Types.ObjectId)(),
              nameSnapshot: "Ghost",
              quantity: 1,
              unit: "pcs",
            },
          ],
        })
      ).rejects.toMatchObject({ code: ERROR_CODES.ITEM_NOT_FOUND });

      expect(
        await ShoppingListItem.countDocuments({ shoppingListId: list._id })
      ).toBe(0);
    });

    it("signals missing and foreign resources with codes", async () => {
      const list = await createList({ familyId, userId, name: "Mine" });
      const missing = new (require("mongoose").Types.ObjectId)();

      await expect(
        updateList({ familyId, id: missing, name: "x" })
      ).rejects.toMatchObject({ code: ERROR_CODES.SHOPPING_LIST_NOT_FOUND });
      await expect(
        updateList({ familyId: missing, id: list._id, name: "x" })
      ).rejects.toMatchObject({ code: ERROR_CODES.RESOURCE_WRONG_FAMILY });
      await expect(
        updateItems({ familyId, updates: [{ id: missing, note: "x" }] })
      ).rejects.toMatchObject({
        code: ERROR_CODES.SHOPPING_LIST_ITEM_NOT_FOUND,
      });
      await expect(
        deleteItems({ familyId, ids: [missing] })
      ).rejects.toMatchObject({
        code: ERROR_CODES.SHOPPING_LIST_ITEM_NOT_FOUND,
      });
    });
  });
});
