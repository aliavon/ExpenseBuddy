const mongoose = require("mongoose");
const {
  Currency,
  Family,
  User,
  Item,
  Purchase,
  InventoryStock,
} = require("../../database/schemas");
const ERROR_CODES = require("../../constants/errorCodes");
const { createPurchases } = require("../purchaseService");

describe("purchaseService.createPurchases", () => {
  let familyId;
  let userId;
  let itemId;

  const row = (overrides = {}) => ({
    itemId,
    quantity: 2,
    unit: "l",
    price: 8,
    date: new Date("2026-03-01T12:00:00Z"),
    ...overrides,
  });

  beforeEach(async () => {
    const currency = await Currency.create({
      name: "Zloty",
      code: "PLN",
      symbol: "zł",
    });
    const user = await User.create({
      firstName: "Ann",
      lastName: "Tester",
      email: "ann@example.com",
      password: "securePassword123",
    });
    const family = await Family.create({
      name: "Family",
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

  it("refuses an item that does not exist and stores none of the batch", async () => {
    await expect(
      createPurchases({
        familyId,
        userId,
        purchases: [row(), row({ itemId: new mongoose.Types.ObjectId() })],
      })
    ).rejects.toMatchObject({ code: ERROR_CODES.ITEM_NOT_FOUND });

    expect(
      await Purchase.countDocuments({}).setOptions({ skipTenantScope: true })
    ).toBe(0);
  });

  it("stores a row that is not flagged for inventory without touching stock", async () => {
    const { purchases, outcomes } = await createPurchases({
      familyId,
      userId,
      purchases: [row()],
    });

    expect(purchases).toHaveLength(1);
    expect(String(purchases[0].familyId)).toBe(String(familyId));
    expect(String(purchases[0].createdByUserId)).toBe(String(userId));
    expect(outcomes).toEqual([{ applied: false }]);
    expect(
      await InventoryStock.countDocuments({}).setOptions({
        skipTenantScope: true,
      })
    ).toBe(0);
  });

  it("collect mode keeps the purchase and reports a refused stock update", async () => {
    await InventoryStock.create({
      familyId,
      itemId,
      currentQuantity: 1,
      unit: "kg",
      minThreshold: 0,
      lastAdjustedByUserId: userId,
    });

    const { purchases, outcomes } = await createPurchases({
      familyId,
      userId,
      onInventoryError: "collect",
      purchases: [row({ applyToInventory: true })],
    });

    expect(purchases).toHaveLength(1);
    expect(outcomes[0].applied).toBe(false);
    expect(outcomes[0].error.code).toBe(ERROR_CODES.INVENTORY_UNIT_MISMATCH);
  });

  it("throw mode fails the call for the same refusal", async () => {
    await InventoryStock.create({
      familyId,
      itemId,
      currentQuantity: 1,
      unit: "kg",
      minThreshold: 0,
      lastAdjustedByUserId: userId,
    });

    await expect(
      createPurchases({
        familyId,
        userId,
        purchases: [row({ applyToInventory: true })],
      })
    ).rejects.toMatchObject({ code: ERROR_CODES.INVENTORY_UNIT_MISMATCH });
  });
});
