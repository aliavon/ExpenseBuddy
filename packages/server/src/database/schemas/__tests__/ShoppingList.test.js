const ShoppingList = require("../ShoppingList");
const Family = require("../Family");
const User = require("../User");
const Currency = require("../Currency");

describe("ShoppingList Schema", () => {
  let testFamily;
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
  });

  it("should create shopping list", async () => {
    const list = await ShoppingList.create({
      familyId: testFamily._id,
      name: "Weekly",
      createdByUserId: testUser._id,
    });

    expect(list.name).toBe("Weekly");
    expect(list.isArchived).toBe(false);
    expect(list.updatedAt).toBeDefined();
  });
});
