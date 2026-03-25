const InventoryStock = require("../InventoryStock");
const Item = require("../Item");
const Family = require("../Family");
const User = require("../User");
const Currency = require("../Currency");

describe("InventoryStock Schema", () => {
  let testFamily;
  let testItem;

  beforeEach(async () => {
    const testCurrency = await Currency.create({
      name: "US Dollar",
      code: "USD",
      symbol: "$",
    });

    const testUser = await User.create({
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
      name: "Stock Item",
      category: "Food",
    });
  });

  it("should create inventory stock with required fields", async () => {
    const stock = await InventoryStock.create({
      familyId: testFamily._id,
      itemId: testItem._id,
      currentQuantity: 3,
      unit: "kg",
      minThreshold: 1,
    });

    expect(stock.familyId.toString()).toBe(testFamily._id.toString());
    expect(stock.itemId.toString()).toBe(testItem._id.toString());
    expect(stock.currentQuantity).toBe(3);
    expect(stock.unit).toBe("kg");
    expect(stock.minThreshold).toBe(1);
    expect(stock.updatedAt).toBeDefined();
  });

  it("should reject duplicate familyId + itemId pair", async () => {
    await InventoryStock.create({
      familyId: testFamily._id,
      itemId: testItem._id,
      currentQuantity: 1,
      unit: "kg",
      minThreshold: 0,
    });

    await expect(
      InventoryStock.create({
        familyId: testFamily._id,
        itemId: testItem._id,
        currentQuantity: 2,
        unit: "kg",
        minThreshold: 1,
      })
    ).rejects.toMatchObject({ code: 11000 });
  });
});
