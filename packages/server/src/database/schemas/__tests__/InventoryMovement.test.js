const InventoryMovement = require("../InventoryMovement");
const Item = require("../Item");
const Family = require("../Family");
const User = require("../User");
const Currency = require("../Currency");
const Purchase = require("../Purchase");
const {
  INVENTORY_MOVEMENT_REASON,
} = require("../../../constants/inventoryEnums");

describe("InventoryMovement Schema", () => {
  let testFamily;
  let testItem;
  let testUser;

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

    testItem = await Item.create({
      familyId: testFamily._id,
      name: "Milk",
      category: "Dairy",
    });
  });

  it("should create movement with required fields", async () => {
    const movement = await InventoryMovement.create({
      familyId: testFamily._id,
      itemId: testItem._id,
      delta: -1,
      reason: INVENTORY_MOVEMENT_REASON.CONSUMPTION,
      resultingQuantity: 4,
      createdByUserId: testUser._id,
      note: "cooked",
    });

    expect(movement.delta).toBe(-1);
    expect(movement.reason).toBe(INVENTORY_MOVEMENT_REASON.CONSUMPTION);
    expect(movement.resultingQuantity).toBe(4);
    expect(movement.createdAt).toBeDefined();
  });

  it("should reject duplicate purchaseId + reason for idempotent purchase application", async () => {
    const purchase = await Purchase.create({
      familyId: testFamily._id,
      createdByUserId: testUser._id,
      itemId: testItem._id,
      quantity: 2,
      unit: "L",
      price: 3,
      date: new Date(),
    });

    await InventoryMovement.create({
      familyId: testFamily._id,
      itemId: testItem._id,
      delta: 2,
      reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
      purchaseId: purchase._id,
    });

    await expect(
      InventoryMovement.create({
        familyId: testFamily._id,
        itemId: testItem._id,
        delta: 2,
        reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
        purchaseId: purchase._id,
      })
    ).rejects.toMatchObject({ code: 11000 });
  });
});
