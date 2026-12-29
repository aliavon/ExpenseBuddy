const mongoose = require("mongoose");
const applyPurchaseToInventory = require("../applyPurchaseToInventory");
const {
  Purchase,
  Item,
  InventoryStock,
  InventoryMovement,
} = require("../../../../database/schemas");
const {
  INVENTORY_MOVEMENT_REASON,
} = require("../../../../constants/inventoryEnums");

describe("applyPurchaseToInventory resolver", () => {
  beforeEach(async () => {
    await Purchase.deleteMany({}, { skipTenantScope: true });
    await Item.deleteMany({}, { skipTenantScope: true });
    await InventoryStock.deleteMany({}, { skipTenantScope: true });
    await InventoryMovement.deleteMany({}, { skipTenantScope: true });
  });

  it("creates stock and PURCHASE movement from an existing purchase", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const userId = context.auth.user.id;
    const item = await Item.create({
      familyId: famId,
      name: "Milk",
      category: "Dairy",
    });
    const purchase = await Purchase.create({
      familyId: famId,
      createdByUserId: userId,
      itemId: item._id,
      quantity: 2,
      unit: "L",
      price: 3,
      date: new Date("2024-06-01"),
    });

    const stock = await applyPurchaseToInventory(
      null,
      { purchaseId: purchase._id.toString() },
      context
    );

    expect(stock.currentQuantity).toBe(2);
    expect(stock.unit).toBe("L");
    const movement = await InventoryMovement.findOne({
      purchaseId: purchase._id,
      reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
    }).setOptions({ skipTenantScope: true });
    expect(movement).not.toBeNull();
    expect(movement.delta).toBe(2);
  });

  it("is idempotent when purchase already applied", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const userId = context.auth.user.id;
    const item = await Item.create({
      familyId: famId,
      name: "Bread",
      category: "Bakery",
    });
    const purchase = await Purchase.create({
      familyId: famId,
      createdByUserId: userId,
      itemId: item._id,
      quantity: 1,
      unit: "pcs",
      price: 2,
      date: new Date("2024-06-02"),
    });

    const first = await applyPurchaseToInventory(
      null,
      { purchaseId: purchase._id.toString() },
      context
    );
    const second = await applyPurchaseToInventory(
      null,
      { purchaseId: purchase._id.toString() },
      context
    );

    expect(second._id.toString()).toBe(first._id.toString());
    expect(second.currentQuantity).toBe(1);
    const movements = await InventoryMovement.countDocuments({
      purchaseId: purchase._id,
      reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
    }).setOptions({ skipTenantScope: true });
    expect(movements).toBe(1);
  });

  it("throws when purchase belongs to another family", async () => {
    const context = global.createMockContext();
    const otherFam = new mongoose.Types.ObjectId();
    const item = await Item.create({
      familyId: otherFam,
      name: "X",
      category: "Y",
    });
    const purchase = await Purchase.create({
      familyId: otherFam,
      createdByUserId: new mongoose.Types.ObjectId(),
      itemId: item._id,
      quantity: 1,
      unit: "kg",
      price: 1,
      date: new Date(),
    });

    await expect(
      applyPurchaseToInventory(
        null,
        { purchaseId: purchase._id.toString() },
        context
      )
    ).rejects.toThrow("Resource does not belong to this family");
  });
});
