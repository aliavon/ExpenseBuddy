const createShoppingList = require("../createShoppingList");
const updateShoppingList = require("../updateShoppingList");
const addShoppingListItems = require("../addShoppingListItems");
const updateShoppingListItems = require("../updateShoppingListItems");
const deleteShoppingListItems = require("../deleteShoppingListItems");
const deleteShoppingList = require("../deleteShoppingList");
const populateShoppingListFromLowStock = require("../populateShoppingListFromLowStock");
const {
  ShoppingList,
  ShoppingListItem,
  Item,
  Currency,
  User,
  Family,
  InventoryStock,
  InventoryMovement,
} = require("../../../../database/schemas");
const {
  upsertStockForFamily,
} = require("../../../../services/inventoryService");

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

describe("shopping list mutations", () => {
  beforeEach(async () => {
    await ShoppingListItem.deleteMany({});
    await ShoppingList.deleteMany({}, { skipTenantScope: true });
    await Item.deleteMany({}, { skipTenantScope: true });
    await InventoryStock.deleteMany({}, { skipTenantScope: true });
    await InventoryMovement.deleteMany({}, { skipTenantScope: true });
  });

  it("createShoppingList sets createdByUserId from lean user (_id only, no id virtual)", async () => {
    const base = global.createMockContext();
    const { _id, familyId, ...rest } = base.auth.user;
    const context = global.createMockContext({
      auth: {
        ...base.auth,
        user: { ...rest, _id, familyId, id: undefined },
      },
    });
    const list = await createShoppingList(
      null,
      { input: { name: "Lean author" } },
      context
    );
    expect(list.createdByUserId.toString()).toBe(_id.toString());
  });

  it("updateShoppingList changes name and archive flag", async () => {
    const context = global.createMockContext();
    const list = await createShoppingList(
      null,
      { input: { name: "Old" } },
      context
    );
    const renamed = await updateShoppingList(
      null,
      { input: { id: list._id.toString(), name: "New" } },
      context
    );
    expect(renamed.name).toBe("New");
    const archived = await updateShoppingList(
      null,
      { input: { id: list._id.toString(), isArchived: true } },
      context
    );
    expect(archived.isArchived).toBe(true);
  });

  it("createShoppingList and addShoppingListItems", async () => {
    const context = global.createMockContext();
    const list = await createShoppingList(
      null,
      { input: { name: "Groceries" } },
      context
    );
    expect(list.name).toBe("Groceries");

    const item = await Item.create({
      familyId: context.auth.user.familyId,
      name: "Eggs",
      category: "Dairy",
    });

    const rows = await addShoppingListItems(
      null,
      {
        items: [
          {
            shoppingListId: list._id.toString(),
            itemId: item._id.toString(),
            nameSnapshot: "Eggs",
            quantity: 6,
            unit: "pcs",
          },
        ],
      },
      context
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(6);
  });

  it("addShoppingListItems rejects alien list", async () => {
    const currency = await Currency.create({
      name: "EUR",
      code: "EUR",
      symbol: "€",
    });
    const owner = await User.create({
      firstName: "X",
      lastName: "Y",
      email: "xy@example.com",
      password: "password123",
    });
    const otherFamily = await Family.create({
      name: "F2",
      ownerId: owner._id,
      currency: currency._id,
    });
    const alienList = await ShoppingList.create({
      familyId: otherFamily._id,
      name: "A",
      createdByUserId: owner._id,
    });

    const context = global.createMockContext();
    const item = await Item.create({
      familyId: context.auth.user.familyId,
      name: "Local",
      category: "C",
    });

    await expect(
      addShoppingListItems(
        null,
        {
          items: [
            {
              shoppingListId: alienList._id.toString(),
              itemId: item._id.toString(),
              nameSnapshot: "Local",
              quantity: 1,
              unit: "u",
            },
          ],
        },
        context
      )
    ).rejects.toMatchObject({ code: "RESOURCE_WRONG_FAMILY" });
  });

  it("updateShoppingListItems and deleteShoppingListItems", async () => {
    const context = global.createMockContext();
    const list = await createShoppingList(
      null,
      { input: { name: "L" } },
      context
    );
    const [row] = await addShoppingListItems(
      null,
      {
        items: [
          {
            shoppingListId: list._id.toString(),
            nameSnapshot: "Bread",
            quantity: 1,
            unit: "loaf",
          },
        ],
      },
      context
    );

    const [updated] = await updateShoppingListItems(
      null,
      {
        updates: [
          {
            id: row._id.toString(),
            checked: true,
            quantity: 2,
          },
        ],
      },
      context
    );
    expect(updated.checked).toBe(true);
    expect(updated.quantity).toBe(2);

    const ok = await deleteShoppingListItems(
      null,
      { ids: [row._id.toString()] },
      context
    );
    expect(ok).toBe(true);
    const left = await ShoppingListItem.findById(row._id);
    expect(left).toBeNull();
  });

  it("updateShoppingListItems books stock under the real user id for a lean authenticated user", async () => {
    const { context, user, family } = await realAuthContext();
    expect(context.auth.user.id).toBe(user._id.toString());
    const item = await Item.create({
      familyId: family._id,
      name: "Milk",
      category: "Dairy",
    });
    const list = await createShoppingList(
      null,
      { input: { name: "Real" } },
      context
    );
    const [row] = await addShoppingListItems(
      null,
      {
        items: [
          {
            shoppingListId: list._id.toString(),
            itemId: item._id.toString(),
            nameSnapshot: "Milk",
            quantity: 3,
            unit: "l",
          },
        ],
      },
      context
    );

    await updateShoppingListItems(
      null,
      { updates: [{ id: row._id.toString(), checked: true }] },
      context
    );

    const movement = await InventoryMovement.findOne({
      itemId: item._id,
    }).setOptions({ skipTenantScope: true });
    expect(movement).not.toBeNull();
    expect(movement.createdByUserId.toString()).toBe(user._id.toString());
  });

  it("deleteShoppingList removes items", async () => {
    const context = global.createMockContext();
    const list = await createShoppingList(
      null,
      { input: { name: "X" } },
      context
    );
    await addShoppingListItems(
      null,
      {
        items: [
          {
            shoppingListId: list._id.toString(),
            nameSnapshot: "Z",
            quantity: 1,
            unit: "u",
          },
        ],
      },
      context
    );

    await deleteShoppingList(null, { id: list._id.toString() }, context);
    const items = await ShoppingListItem.find({
      shoppingListId: list._id,
    });
    expect(items).toHaveLength(0);
    expect(
      await ShoppingList.findById(list._id).setOptions({
        skipTenantScope: true,
      })
    ).toBeNull();
  });

  it("populateShoppingListFromLowStock with mergeExisting", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const item = await Item.create({
      familyId: famId,
      name: "Sugar",
      category: "P",
    });
    await upsertStockForFamily({
      familyId: famId,
      userId: context.auth.user.id,
      itemId: item._id,
      unit: "kg",
      minThreshold: 5,
      currentQuantity: 1,
    });

    const list = await createShoppingList(
      null,
      { input: { name: "Low" } },
      context
    );

    await populateShoppingListFromLowStock(
      null,
      {
        input: {
          shoppingListId: list._id.toString(),
          mergeExisting: false,
        },
      },
      context
    );
    await populateShoppingListFromLowStock(
      null,
      {
        input: {
          shoppingListId: list._id.toString(),
          mergeExisting: true,
        },
      },
      context
    );

    const lines = await ShoppingListItem.find({ shoppingListId: list._id });
    expect(lines).toHaveLength(1);
    const once = Math.max(1, 5 - 1);
    expect(lines[0].quantity).toBe(once * 2);
  });
});
