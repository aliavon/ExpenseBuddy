const getShoppingList = require("../getShoppingList");
const {
  ShoppingList,
  ShoppingListItem,
  Currency,
  User,
  Family,
} = require("../../../../database/schemas");
const mongoose = require("mongoose");

describe("getShoppingList resolver", () => {
  beforeEach(async () => {
    await ShoppingListItem.deleteMany({});
    await ShoppingList.deleteMany({});
    await Family.deleteMany({});
    await User.deleteMany({});
    await Currency.deleteMany({});
  });

  it("returns null when list does not exist", async () => {
    const context = global.createMockContext();
    const fakeId = new mongoose.Types.ObjectId().toString();
    const result = await getShoppingList(null, { id: fakeId }, context);
    expect(result).toBeNull();
  });

  it("throws when list belongs to another family", async () => {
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
    const list = await ShoppingList.create({
      familyId: otherFamily._id,
      name: "Alien",
      createdByUserId: owner._id,
    });

    const context = global.createMockContext();
    await expect(
      getShoppingList(null, { id: list._id.toString() }, context)
    ).rejects.toThrow("Shopping list does not belong to this family");
  });

  it("returns list for same family", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const userId = context.auth.user.id;
    const list = await ShoppingList.create({
      familyId: famId,
      name: "Mine",
      createdByUserId: userId,
    });

    const result = await getShoppingList(
      null,
      { id: list._id.toString() },
      context
    );
    expect(result._id.toString()).toBe(list._id.toString());
  });
});
