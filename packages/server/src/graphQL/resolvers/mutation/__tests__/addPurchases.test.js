const mongoose = require("mongoose");
const addPurchasesResolver = require("../addPurchases");
const {
  Purchase,
  Item,
  InventoryStock,
  InventoryMovement,
  Currency,
  User,
  Family,
} = require("../../../../database/schemas");
const {
  INVENTORY_MOVEMENT_REASON,
} = require("../../../../constants/inventoryEnums");

jest.mock("../../../../auth/jwtUtils", () => ({
  ...jest.requireActual("../../../../auth/jwtUtils"),
  verifyAccessToken: jest.fn(),
  extractTokenFromHeader: jest.fn(() => "t"),
}));
jest.mock("../../../../auth/redisClient", () => ({
  ...jest.requireActual("../../../../auth/redisClient"),
  isTokenBlacklisted: jest.fn().mockResolvedValue(false),
}));
const { enhanceContextWithAuth } = require("../../../../auth/authContext");
const { verifyAccessToken } = require("../../../../auth/jwtUtils");

// The resolver refuses an item the family does not own, so a test row that names an item nobody
// created gets one in the caller family first.
async function addPurchases(parent, args, context) {
  for (const row of args.purchases) {
    const known = await Item.exists({ _id: row.itemId }).setOptions({
      skipTenantScope: true,
    });
    if (!known) {
      await Item.create({
        _id: row.itemId,
        familyId: context.auth.user.familyId,
        name: `Item ${row.itemId}`,
        category: "Test",
      });
    }
  }
  return addPurchasesResolver(parent, args, context);
}

// Builds the context through the real auth path: a lean user from the database, no mock `id`.
async function realAuthContext() {
  const currency = await Currency.create({
    name: "USD",
    code: "USD",
    symbol: "$",
  });
  const user = await User.create({
    firstName: "Real",
    lastName: "User",
    email: "real@example.com",
    password: "password123",
    roleInFamily: "OWNER",
  });
  const family = await Family.create({
    name: "Real",
    ownerId: user._id,
    currency: currency._id,
  });
  await User.updateOne({ _id: user._id }, { familyId: family._id });
  verifyAccessToken.mockReturnValue({ userId: user._id.toString() });
  const base = global.createMockContext();
  const { auth: _mockAuth, ...rest } = base;
  const context = await enhanceContextWithAuth(
    { request: { headers: { authorization: "Bearer t" } } },
    rest
  );
  return { context, user, family };
}

describe("addPurchases mutation", () => {
  beforeEach(async () => {
    await Purchase.deleteMany({}, { skipTenantScope: true });
    await Item.deleteMany({}, { skipTenantScope: true });
    await InventoryStock.deleteMany({}, { skipTenantScope: true });
    await InventoryMovement.deleteMany({}, { skipTenantScope: true });
  });

  const createPurchaseData = (overrides = {}) => ({
    itemId: global.createMockId(),
    quantity: 2,
    unit: "kg",
    price: 15.99,
    date: new Date("2024-01-15"),
    ...overrides,
  });

  it("stores the real user id as createdByUserId for a lean authenticated user", async () => {
    const { context, user } = await realAuthContext();
    expect(context.auth.user.id).toBe(user._id.toString());

    const [row] = await addPurchases(
      null,
      { purchases: [createPurchaseData()] },
      context
    );

    expect(row.createdByUserId.toString()).toBe(user._id.toString());
  });

  it("should add single purchase successfully", async () => {
    const purchaseData = createPurchaseData();
    const context = global.createMockContext();

    const result = await addPurchases(
      null,
      { purchases: [purchaseData] },
      context
    );

    expect(result).toHaveLength(1);
    expect(result[0].itemId.toString()).toBe(purchaseData.itemId.toString());
    expect(result[0].quantity).toBe(purchaseData.quantity);
    expect(result[0].unit).toBe(purchaseData.unit);
    expect(result[0].price).toBe(purchaseData.price);
    expect(result[0]).toHaveProperty("_id");
    expect(result[0].familyId.toString()).toBe(context.auth.user.familyId);
    expect(result[0].createdByUserId.toString()).toBe(context.auth.user.id);
    expect(context.logger.info).toHaveBeenCalledWith(
      {
        count: 1,
        userId: context.auth.user.id,
        familyId: context.auth.user.familyId,
      },
      "Successfully added purchases for family"
    );
  });

  it("should add multiple purchases successfully", async () => {
    const purchases = [
      createPurchaseData({ quantity: 1, price: 10.5 }),
      createPurchaseData({ quantity: 3, price: 25.99 }),
      createPurchaseData({ quantity: 2, price: 18.75 }),
    ];
    const context = global.createMockContext();

    const result = await addPurchases(null, { purchases }, context);

    expect(result).toHaveLength(3);
    expect(result[0].quantity).toBe(1);
    expect(result[1].quantity).toBe(3);
    expect(result[2].quantity).toBe(2);
    result.forEach((purchase) => {
      expect(purchase.familyId.toString()).toBe(context.auth.user.familyId);
      expect(purchase.createdByUserId.toString()).toBe(context.auth.user.id);
    });
    expect(context.logger.info).toHaveBeenCalledWith(
      {
        count: 3,
        userId: context.auth.user.id,
        familyId: context.auth.user.familyId,
      },
      "Successfully added purchases for family"
    );
  });

  it("should handle empty purchases array", async () => {
    const context = global.createMockContext();

    const result = await addPurchases(null, { purchases: [] }, context);

    expect(result).toEqual([]);
    expect(context.logger.info).toHaveBeenCalledWith(
      {
        count: 0,
        userId: context.auth.user.id,
        familyId: context.auth.user.familyId,
      },
      "Successfully added purchases for family"
    );
  });

  it("should add purchases with all optional fields", async () => {
    const purchaseData = createPurchaseData({
      discount: 2.5,
      note: "Fresh organic apples",
    });
    const context = global.createMockContext();

    const result = await addPurchases(
      null,
      { purchases: [purchaseData] },
      context
    );

    expect(result).toHaveLength(1);
    expect(result[0].discount).toBe(2.5);
    expect(result[0].note).toBe("Fresh organic apples");
  });

  it("should add purchases with different item IDs", async () => {
    const purchases = [
      createPurchaseData({ itemId: global.createMockId() }),
      createPurchaseData({ itemId: global.createMockId() }),
      createPurchaseData({ itemId: global.createMockId() }),
    ];
    const context = global.createMockContext();

    const result = await addPurchases(null, { purchases }, context);

    expect(result).toHaveLength(3);
    const itemIds = result.map((p) => p.itemId.toString());
    const uniqueItemIds = [...new Set(itemIds)];
    expect(uniqueItemIds).toHaveLength(3);
  });

  it("should handle purchases with decimal quantities", async () => {
    const purchaseData = createPurchaseData({
      quantity: 2.5,
      unit: "kg",
    });
    const context = global.createMockContext();

    const result = await addPurchases(
      null,
      { purchases: [purchaseData] },
      context
    );

    expect(result[0].quantity).toBe(2.5);
  });

  it("should handle purchases with different units", async () => {
    const purchases = [
      createPurchaseData({ unit: "kg" }),
      createPurchaseData({ unit: "lbs" }),
      createPurchaseData({ unit: "pieces" }),
      createPurchaseData({ unit: "liters" }),
    ];
    const context = global.createMockContext();

    const result = await addPurchases(null, { purchases }, context);

    expect(result).toHaveLength(4);
    expect(result.map((p) => p.unit)).toEqual([
      "kg",
      "lbs",
      "pieces",
      "liters",
    ]);
  });

  it("should handle purchases with different dates", async () => {
    const purchases = [
      createPurchaseData({ date: new Date("2024-01-01") }),
      createPurchaseData({ date: new Date("2024-02-15") }),
      createPurchaseData({ date: new Date("2024-03-30") }),
    ];
    const context = global.createMockContext();

    const result = await addPurchases(null, { purchases }, context);

    expect(result).toHaveLength(3);
    expect(result[0].date).toEqual(new Date("2024-01-01"));
    expect(result[1].date).toEqual(new Date("2024-02-15"));
    expect(result[2].date).toEqual(new Date("2024-03-30"));
  });

  it("should handle large batch of purchases", async () => {
    const purchases = [];
    for (let i = 1; i <= 50; i++) {
      purchases.push(
        createPurchaseData({
          quantity: i,
          price: i * 1.5,
        })
      );
    }
    const context = global.createMockContext();

    const result = await addPurchases(null, { purchases }, context);

    expect(result).toHaveLength(50);
    expect(result[0].quantity).toBe(1);
    expect(result[49].quantity).toBe(50);
    result.forEach((purchase) => {
      expect(purchase.familyId.toString()).toBe(context.auth.user.familyId);
      expect(purchase.createdByUserId.toString()).toBe(context.auth.user.id);
    });
    expect(context.logger.info).toHaveBeenCalledWith(
      {
        count: 50,
        userId: context.auth.user.id,
        familyId: context.auth.user.familyId,
      },
      "Successfully added purchases for family"
    );
  });

  it("should handle purchases with zero discount", async () => {
    const purchaseData = createPurchaseData({
      discount: 0,
    });
    const context = global.createMockContext();

    const result = await addPurchases(
      null,
      { purchases: [purchaseData] },
      context
    );

    expect(result[0].discount).toBe(0);
  });

  it("should handle purchases with special characters in note", async () => {
    const purchaseData = createPurchaseData({
      note: "Café au lait & croissants - très délicieux! 🥐☕",
    });
    const context = global.createMockContext();

    const result = await addPurchases(
      null,
      { purchases: [purchaseData] },
      context
    );

    expect(result[0].note).toBe(
      "Café au lait & croissants - très délicieux! 🥐☕"
    );
  });

  it("should handle database errors gracefully", async () => {
    const context = global.createMockContext();

    // Mock Purchase.insertMany to throw an error
    const originalInsertMany = Purchase.insertMany;
    Purchase.insertMany = jest
      .fn()
      .mockRejectedValue(new Error("Database connection failed"));

    await expect(
      addPurchases(null, { purchases: [createPurchaseData()] }, context)
    ).rejects.toThrow("Database connection failed");

    // Restore original method
    Purchase.insertMany = originalInsertMany;
  });

  it("should preserve insertion order", async () => {
    const purchases = [
      createPurchaseData({ quantity: 1, price: 10 }),
      createPurchaseData({ quantity: 2, price: 20 }),
      createPurchaseData({ quantity: 3, price: 30 }),
    ];
    const context = global.createMockContext();

    const result = await addPurchases(null, { purchases }, context);

    expect(result[0].quantity).toBe(1);
    expect(result[1].quantity).toBe(2);
    expect(result[2].quantity).toBe(3);
  });

  it("should handle purchases with very high prices", async () => {
    const purchaseData = createPurchaseData({
      price: 999999.99,
    });
    const context = global.createMockContext();

    const result = await addPurchases(
      null,
      { purchases: [purchaseData] },
      context
    );

    expect(result[0].price).toBe(999999.99);
  });

  it("should handle purchases with very small quantities", async () => {
    const purchaseData = createPurchaseData({
      quantity: 0.001,
    });
    const context = global.createMockContext();

    const result = await addPurchases(
      null,
      { purchases: [purchaseData] },
      context
    );

    expect(result[0].quantity).toBe(0.001);
  });

  it("applies purchase to inventory when applyToInventory is true", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const item = await Item.create({
      familyId: famId,
      name: "Apple",
      category: "Fruit",
    });
    const purchaseData = createPurchaseData({
      itemId: item._id.toString(),
      quantity: 4,
      unit: "kg",
      applyToInventory: true,
    });

    const result = await addPurchases(
      null,
      { purchases: [purchaseData] },
      context
    );

    expect(result).toHaveLength(1);
    const stock = await InventoryStock.findOne({
      familyId: famId,
      itemId: item._id,
    });
    expect(stock).not.toBeNull();
    expect(stock.currentQuantity).toBe(4);
    expect(stock.unit).toBe("kg");
    const movement = await InventoryMovement.findOne({
      familyId: famId,
      itemId: item._id,
      reason: INVENTORY_MOVEMENT_REASON.PURCHASE,
    });
    expect(movement).not.toBeNull();
    expect(movement.purchaseId.toString()).toBe(result[0]._id.toString());
  });

  it("does not touch inventory when applyToInventory is false or omitted", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const item = await Item.create({
      familyId: famId,
      name: "Pear",
      category: "Fruit",
    });
    await addPurchases(
      null,
      {
        purchases: [
          createPurchaseData({
            itemId: item._id.toString(),
            applyToInventory: false,
          }),
          createPurchaseData({ itemId: item._id.toString() }),
        ],
      },
      context
    );
    const count = await InventoryStock.countDocuments({
      familyId: famId,
      itemId: item._id,
    });
    expect(count).toBe(0);
  });

  it("rejects applyToInventory when item belongs to another family", async () => {
    const currency = await Currency.create({
      name: "USD",
      code: "USD",
      symbol: "$",
    });
    const owner = await User.create({
      firstName: "O",
      lastName: "W",
      email: "other@example.com",
      password: "password123",
    });
    const otherFamily = await Family.create({
      name: "Other",
      ownerId: owner._id,
      currency: currency._id,
    });
    const alienItem = await Item.create({
      familyId: otherFamily._id,
      name: "Alien",
      category: "X",
    });

    const context = global.createMockContext();
    const purchaseData = createPurchaseData({
      itemId: alienItem._id.toString(),
      applyToInventory: true,
    });

    await expect(
      addPurchases(null, { purchases: [purchaseData] }, context)
    ).rejects.toThrow("Item does not belong to this family");

    const purchases = await Purchase.find({
      familyId: new mongoose.Types.ObjectId(context.auth.user.familyId),
    });
    expect(purchases).toHaveLength(0);
  });
});
