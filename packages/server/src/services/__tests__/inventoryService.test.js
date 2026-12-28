const Currency = require("../../database/schemas/Currency");
const Family = require("../../database/schemas/Family");
const User = require("../../database/schemas/User");
const Item = require("../../database/schemas/Item");
const Purchase = require("../../database/schemas/Purchase");
const InventoryStock = require("../../database/schemas/InventoryStock");
const InventoryMovement = require("../../database/schemas/InventoryMovement");
const { INVENTORY_MOVEMENT_REASON } = require("../../constants/inventoryEnums");
const ERROR_CODES = require("../../constants/errorCodes");
const withTransaction = require("../../database/withTransaction");
const {
  upsertStockForFamily,
  adjustQuantity,
  applyPurchaseToInventory,
  applyListCheckout,
  listLowStock,
} = require("../inventoryService");

const rejectsWithCode = async (promise, code) => {
  const err = await promise.then(
    () => null,
    (e) => e
  );
  expect(err).not.toBeNull();
  expect(err.code).toBe(code);
};

describe("inventoryService", () => {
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
      name: "Sugar",
      category: "Pantry",
    });
    familyId = family._id;
    userId = user._id;
    itemId = item._id;
  });

  describe("upsertStockForFamily", () => {
    it("creates stock and INITIAL movement", async () => {
      const stock = await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "kg",
        minThreshold: 2,
        currentQuantity: 5,
      });

      expect(stock.currentQuantity).toBe(5);
      const movements = await InventoryMovement.find({
        itemId,
        reason: INVENTORY_MOVEMENT_REASON.INITIAL,
      }).setOptions({ skipTenantScope: true });
      expect(movements).toHaveLength(1);
      expect(movements[0].delta).toBe(5);
      expect(movements[0].resultingQuantity).toBe(5);
    });

    it("updates quantity and writes MANUAL_ADJUST when quantity changes", async () => {
      await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "kg",
        minThreshold: 1,
        currentQuantity: 4,
      });

      await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "kg",
        minThreshold: 3,
        currentQuantity: 10,
      });

      const stock = await InventoryStock.findOne({ familyId, itemId });
      expect(stock.minThreshold).toBe(3);
      expect(stock.currentQuantity).toBe(10);

      const adjust = await InventoryMovement.find({
        reason: INVENTORY_MOVEMENT_REASON.MANUAL_ADJUST,
      }).setOptions({ skipTenantScope: true });
      expect(adjust).toHaveLength(1);
      expect(adjust[0].delta).toBe(6);
    });

    it("rejects item from another family", async () => {
      const otherCurrency = await Currency.create({
        name: "Euro",
        code: "EUR",
        symbol: "€",
      });
      const otherUser = await User.create({
        firstName: "Jane",
        lastName: "Doe",
        email: "jane@example.com",
        password: "securePassword123",
      });
      const otherFamily = await Family.create({
        name: "Other",
        ownerId: otherUser._id,
        currency: otherCurrency._id,
      });
      const alienItem = await Item.create({
        familyId: otherFamily._id,
        name: "Alien",
        category: "X",
      });

      await expect(
        upsertStockForFamily({
          familyId,
          userId,
          itemId: alienItem._id,
          unit: "kg",
          minThreshold: 0,
          currentQuantity: 1,
        })
      ).rejects.toMatchObject({ code: ERROR_CODES.RESOURCE_WRONG_FAMILY });
    });
  });

  describe("adjustQuantity", () => {
    beforeEach(async () => {
      await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "kg",
        minThreshold: 0,
        currentQuantity: 5,
      });
    });

    it("applies delta and records movement", async () => {
      const stock = await adjustQuantity({
        familyId,
        userId,
        itemId,
        delta: -2,
        reason: INVENTORY_MOVEMENT_REASON.CONSUMPTION,
        note: "baked",
      });

      expect(stock.currentQuantity).toBe(3);
      const m = await InventoryMovement.findOne({
        reason: INVENTORY_MOVEMENT_REASON.CONSUMPTION,
      }).setOptions({ skipTenantScope: true });
      expect(m.delta).toBe(-2);
      expect(m.resultingQuantity).toBe(3);
      expect(m.note).toBe("baked");
    });

    it("rejects negative resulting quantity", async () => {
      await expect(
        adjustQuantity({
          familyId,
          userId,
          itemId,
          delta: -10,
          reason: INVENTORY_MOVEMENT_REASON.CONSUMPTION,
          note: "",
        })
      ).rejects.toMatchObject({
        code: ERROR_CODES.INVENTORY_NEGATIVE_QUANTITY,
      });
    });
  });

  describe("applyPurchaseToInventory", () => {
    it("is idempotent for the same purchase", async () => {
      const purchase = await Purchase.create({
        familyId,
        createdByUserId: userId,
        itemId,
        quantity: 3,
        unit: "kg",
        price: 9,
        date: new Date(),
      });

      await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "kg",
        minThreshold: 0,
        currentQuantity: 1,
      });

      const first = await applyPurchaseToInventory(
        purchase._id,
        familyId,
        userId
      );
      const second = await applyPurchaseToInventory(
        purchase._id,
        familyId,
        userId
      );

      expect(first.currentQuantity).toBe(4);
      expect(second.currentQuantity).toBe(4);

      const movements = await InventoryMovement.find({
        purchaseId: purchase._id,
        reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
      }).setOptions({ skipTenantScope: true });
      expect(movements).toHaveLength(1);
    });

    it("throws on unit mismatch with existing stock", async () => {
      const purchase = await Purchase.create({
        familyId,
        createdByUserId: userId,
        itemId,
        quantity: 1,
        unit: "L",
        price: 2,
        date: new Date(),
      });

      await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "kg",
        minThreshold: 0,
        currentQuantity: 1,
      });

      await expect(
        applyPurchaseToInventory(purchase._id, familyId, userId)
      ).rejects.toMatchObject({ code: ERROR_CODES.INVENTORY_UNIT_MISMATCH });
    });
  });

  describe("listLowStock", () => {
    it("returns stocks at or below threshold", async () => {
      const item2 = await Item.create({
        familyId,
        name: "Salt",
        category: "Pantry",
      });

      await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "kg",
        minThreshold: 5,
        currentQuantity: 5,
      });
      await upsertStockForFamily({
        familyId,
        userId,
        itemId: item2._id,
        unit: "g",
        minThreshold: 100,
        currentQuantity: 200,
      });

      const low = await listLowStock(familyId);
      expect(low).toHaveLength(1);
      expect(low[0].itemId.toString()).toBe(itemId.toString());
    });
  });
  describe("atomicity", () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("adjustQuantity leaves stock unchanged when the movement insert fails", async () => {
      await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "kg",
        minThreshold: 1,
        currentQuantity: 5,
      });
      jest
        .spyOn(InventoryMovement, "create")
        .mockRejectedValueOnce(new Error("insert failed"));

      await expect(
        adjustQuantity({
          familyId,
          userId,
          itemId,
          delta: 3,
          reason: INVENTORY_MOVEMENT_REASON.MANUAL_ADJUST,
        })
      ).rejects.toThrow("insert failed");

      const stock = await InventoryStock.findOne({ familyId, itemId });
      expect(stock.currentQuantity).toBe(5);
      expect(
        await InventoryMovement.countDocuments({ itemId }).setOptions({
          skipTenantScope: true,
        })
      ).toBe(1);
    });

    it("applyPurchaseToInventory writes neither stock nor movement when the movement insert fails", async () => {
      const purchase = await Purchase.create({
        familyId,
        createdByUserId: userId,
        itemId,
        quantity: 2,
        unit: "kg",
        price: 10,
        date: new Date(),
      });
      jest
        .spyOn(InventoryMovement, "create")
        .mockRejectedValueOnce(new Error("insert failed"));

      await expect(
        applyPurchaseToInventory(purchase._id, familyId, userId)
      ).rejects.toThrow("insert failed");

      expect(await InventoryStock.countDocuments({ familyId, itemId })).toBe(0);
      expect(
        await InventoryMovement.countDocuments({ itemId }).setOptions({
          skipTenantScope: true,
        })
      ).toBe(0);
    });
  });

  describe("applyListCheckout", () => {
    const line = (overrides = {}) => ({
      _id: new (require("mongoose").Types.ObjectId)(),
      shoppingListId: new (require("mongoose").Types.ObjectId)(),
      itemId,
      quantity: 3,
      unit: "kg",
      ...overrides,
    });

    beforeEach(async () => {
      await upsertStockForFamily({
        familyId,
        userId,
        itemId,
        unit: "kg",
        minThreshold: 5,
        currentQuantity: 2,
      });
    });

    it("books a checked line into stock and records LIST_CHECKOUT with list ids", async () => {
      const l = line();
      const stock = await withTransaction((session) =>
        applyListCheckout({ familyId, userId, line: l, direction: 1, session })
      );

      expect(stock.currentQuantity).toBe(5);
      const movement = await InventoryMovement.findOne({
        reason: INVENTORY_MOVEMENT_REASON.LIST_CHECKOUT,
      }).setOptions({ skipTenantScope: true });
      expect(movement.delta).toBe(3);
      expect(movement.resultingQuantity).toBe(5);
      expect(movement.shoppingListId.toString()).toBe(
        l.shoppingListId.toString()
      );
      expect(movement.shoppingListItemId.toString()).toBe(l._id.toString());
    });

    it("reverses with direction -1 and rejects a reversal that would go negative", async () => {
      const l = line();
      await withTransaction((session) =>
        applyListCheckout({ familyId, userId, line: l, direction: 1, session })
      );
      const back = await withTransaction((session) =>
        applyListCheckout({ familyId, userId, line: l, direction: -1, session })
      );
      expect(back.currentQuantity).toBe(2);

      await rejectsWithCode(
        withTransaction((session) =>
          applyListCheckout({
            familyId,
            userId,
            line: line({ quantity: 10 }),
            direction: -1,
            session,
          })
        ),
        ERROR_CODES.INVENTORY_NEGATIVE_QUANTITY
      );
      const stock = await InventoryStock.findOne({ familyId, itemId });
      expect(stock.currentQuantity).toBe(2);
    });

    it("fails with the unit mismatch code and writes nothing", async () => {
      await rejectsWithCode(
        withTransaction((session) =>
          applyListCheckout({
            familyId,
            userId,
            line: line({ unit: "lb" }),
            direction: 1,
            session,
          })
        ),
        ERROR_CODES.INVENTORY_UNIT_MISMATCH
      );
      expect(
        await InventoryMovement.countDocuments({
          reason: INVENTORY_MOVEMENT_REASON.LIST_CHECKOUT,
        }).setOptions({ skipTenantScope: true })
      ).toBe(0);
    });

    it("creates stock for a line whose item has none, and ignores a free-text line", async () => {
      const other = await Item.create({
        familyId,
        name: "Salt",
        category: "Pantry",
      });
      const created = await withTransaction((session) =>
        applyListCheckout({
          familyId,
          userId,
          line: line({ itemId: other._id, quantity: 1, unit: "pcs" }),
          direction: 1,
          session,
        })
      );
      expect(created.currentQuantity).toBe(1);
      expect(created.minThreshold).toBe(0);

      const none = await withTransaction((session) =>
        applyListCheckout({
          familyId,
          userId,
          line: line({ itemId: null }),
          direction: 1,
          session,
        })
      );
      expect(none).toBeNull();
    });
  });
});
