const Currency = require("../../database/schemas/Currency");
const Family = require("../../database/schemas/Family");
const User = require("../../database/schemas/User");
const Item = require("../../database/schemas/Item");
const ShoppingListItem = require("../../database/schemas/ShoppingListItem");
const {
  SHOPPING_LIST_ITEM_SOURCE,
  INVENTORY_MOVEMENT_REASON,
} = require("../../constants/inventoryEnums");
const ShoppingList = require("../../database/schemas/ShoppingList");
const InventoryStock = require("../../database/schemas/InventoryStock");
const InventoryMovement = require("../../database/schemas/InventoryMovement");
const ERROR_CODES = require("../../constants/errorCodes");
const { upsertStockForFamily, adjustQuantity } = require("../inventoryService");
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
      expect(
        await ShoppingList.countDocuments({ _id: list._id }).setOptions({
          skipTenantScope: true,
        })
      ).toBe(0);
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

    it("addItems rejects a row without a name instead of storing the text 'undefined'", async () => {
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
            { shoppingListId: list._id, quantity: 1, unit: "pcs" },
          ],
        })
      ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_ERROR });

      expect(
        await ShoppingListItem.countDocuments({ shoppingListId: list._id })
      ).toBe(0);
      await expect(
        addItems({
          familyId,
          items: [
            {
              shoppingListId: list._id,
              nameSnapshot: "   ",
              quantity: 1,
              unit: "pcs",
            },
          ],
        })
      ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_ERROR });
    });

    it("deleteItems treats a repeated id as one line", async () => {
      const list = await createList({ familyId, userId, name: "Dup" });
      const [line, other] = await addItems({
        familyId,
        items: [
          {
            shoppingListId: list._id,
            nameSnapshot: "A",
            quantity: 1,
            unit: "pcs",
          },
          {
            shoppingListId: list._id,
            nameSnapshot: "B",
            quantity: 1,
            unit: "pcs",
          },
        ],
      });

      await expect(
        deleteItems({ familyId, ids: [line._id, line._id.toString()] })
      ).resolves.toBe(true);

      const left = await ShoppingListItem.find({ shoppingListId: list._id });
      expect(left.map((l) => l._id.toString())).toEqual([other._id.toString()]);
    });

    it("deleteList keeps the lines when removing the list fails", async () => {
      const list = await createList({ familyId, userId, name: "Doomed" });
      await addItems({
        familyId,
        items: [
          {
            shoppingListId: list._id,
            nameSnapshot: "A",
            quantity: 1,
            unit: "pcs",
          },
        ],
      });
      const spy = jest
        .spyOn(ShoppingList, "deleteOne")
        .mockRejectedValueOnce(new Error("disk full"));

      await expect(deleteList({ familyId, id: list._id })).rejects.toThrow(
        "disk full"
      );
      spy.mockRestore();

      expect(
        await ShoppingListItem.countDocuments({ shoppingListId: list._id })
      ).toBe(1);
      expect(
        await ShoppingList.countDocuments({ _id: list._id, familyId })
      ).toBe(1);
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
  describe("check-off books stock", () => {
    let list;
    let line;

    const stockQty = async () =>
      (await InventoryStock.findOne({ familyId, itemId })).currentQuantity;
    const checkoutMovements = () =>
      InventoryMovement.find({
        reason: INVENTORY_MOVEMENT_REASON.LIST_CHECKOUT,
      })
        .setOptions({ skipTenantScope: true })
        .sort({ createdAt: 1, _id: 1 });
    const setChecked = (checked, id = line._id) =>
      updateItems({ familyId, userId, updates: [{ id, checked }] });

    beforeEach(async () => {
      await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "L",
        minThreshold: 5,
        currentQuantity: 2,
      });
      list = await createList({ familyId, userId, name: "Run" });
      [line] = await addItems({
        familyId,
        items: [
          {
            shoppingListId: list._id,
            itemId,
            nameSnapshot: "Milk",
            quantity: 3,
            unit: "L",
          },
        ],
      });
    });

    it("checking a line raises stock and records LIST_CHECKOUT with list ids", async () => {
      const [checked] = await setChecked(true);

      expect(checked.checked).toBe(true);
      expect(await stockQty()).toBe(5);
      const movements = await checkoutMovements();
      expect(movements).toHaveLength(1);
      expect(movements[0].delta).toBe(3);
      expect(movements[0].resultingQuantity).toBe(5);
      expect(movements[0].shoppingListId.toString()).toBe(list._id.toString());
      expect(movements[0].shoppingListItemId.toString()).toBe(
        line._id.toString()
      );
    });

    it("sending checked=true twice changes stock and ledger once", async () => {
      await setChecked(true);
      await setChecked(true);

      expect(await stockQty()).toBe(5);
      expect(await checkoutMovements()).toHaveLength(1);
    });

    it("unchecking restores stock with a -3 movement", async () => {
      await setChecked(true);
      await setChecked(false);

      expect(await stockQty()).toBe(2);
      const movements = await checkoutMovements();
      expect(movements.map((m) => m.delta)).toEqual([3, -3]);
      const stored = await ShoppingListItem.findById(line._id);
      expect(stored.checked).toBe(false);

      await setChecked(false);
      expect(await checkoutMovements()).toHaveLength(2);
    });

    it("unchecking reverses what was booked even if the quantity was edited meanwhile", async () => {
      await setChecked(true);
      await updateItems({
        familyId,
        userId,
        updates: [{ id: line._id, quantity: 9 }],
      });
      await setChecked(false);

      expect(await stockQty()).toBe(2);
    });

    it("an uncheck that would take stock below zero fails and changes nothing", async () => {
      await setChecked(true);
      await adjustQuantity({
        familyId,
        userId,
        itemId,
        delta: -4,
        reason: INVENTORY_MOVEMENT_REASON.CONSUMPTION,
      });

      await expect(setChecked(false)).rejects.toMatchObject({
        code: ERROR_CODES.INVENTORY_NEGATIVE_QUANTITY,
      });

      expect(await stockQty()).toBe(1);
      const stored = await ShoppingListItem.findById(line._id);
      expect(stored.checked).toBe(true);
    });

    it("a unit mismatch fails with its code and the line stays unchecked", async () => {
      await updateItems({
        familyId,
        userId,
        updates: [{ id: line._id, unit: "kg" }],
      });

      await expect(setChecked(true)).rejects.toMatchObject({
        code: ERROR_CODES.INVENTORY_UNIT_MISMATCH,
      });

      const stored = await ShoppingListItem.findById(line._id);
      expect(stored.checked).toBe(false);
      expect(await stockQty()).toBe(2);
      expect(await checkoutMovements()).toHaveLength(0);
    });

    it("a free-text line without an item only toggles the flag", async () => {
      const [free] = await addItems({
        familyId,
        items: [
          {
            shoppingListId: list._id,
            nameSnapshot: "Batteries",
            quantity: 1,
            unit: "pcs",
          },
        ],
      });

      const [checked] = await setChecked(true, free._id);

      expect(checked.checked).toBe(true);
      expect(await checkoutMovements()).toHaveLength(0);
      expect(await stockQty()).toBe(2);
    });
  });
});
