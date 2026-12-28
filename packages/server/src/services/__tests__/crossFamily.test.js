const mongoose = require("mongoose");
const {
  Currency,
  Family,
  User,
  Item,
  Purchase,
  ShoppingList,
  ShoppingListItem,
  InventoryStock,
  InventoryMovement,
} = require("../../database/schemas");
const ERROR_CODES = require("../../constants/errorCodes");
const inventory = require("../inventoryService");
const shopping = require("../shoppingListService");
const { createPurchases } = require("../purchaseService");

const MODELS = {
  items: Item,
  purchases: Purchase,
  lists: ShoppingList,
  lines: ShoppingListItem,
  stocks: InventoryStock,
  movements: InventoryMovement,
};

// Everything in the database, regardless of family. A refused cross-family call must leave it
// exactly as it was.
async function snapshotAll() {
  const out = {};
  for (const [key, Model] of Object.entries(MODELS)) {
    const docs = await Model.find({})
      .setOptions({ skipTenantScope: true })
      .sort({ _id: 1 })
      .lean();
    out[key] = JSON.parse(JSON.stringify(docs));
  }
  return out;
}

async function seedFamily(label, currency) {
  const user = await User.create({
    firstName: label,
    lastName: "Tester",
    email: `${label.toLowerCase()}@example.com`,
    password: "securePassword123",
  });
  const family = await Family.create({
    name: `Family ${label}`,
    ownerId: user._id,
    currency: currency._id,
  });
  const item = await Item.create({
    familyId: family._id,
    name: `Milk ${label}`,
    category: "Dairy",
  });
  const stock = await InventoryStock.create({
    familyId: family._id,
    itemId: item._id,
    currentQuantity: 2,
    unit: "l",
    minThreshold: 5,
    lastAdjustedByUserId: user._id,
  });
  const list = await ShoppingList.create({
    familyId: family._id,
    name: `List ${label}`,
    createdByUserId: user._id,
  });
  const line = await ShoppingListItem.create({
    shoppingListId: list._id,
    itemId: item._id,
    nameSnapshot: item.name,
    quantity: 3,
    unit: "l",
  });
  const spare = await Item.create({
    familyId: family._id,
    name: `Spare ${label}`,
    category: "Other",
  });
  const purchase = await Purchase.create({
    familyId: family._id,
    createdByUserId: user._id,
    itemId: item._id,
    quantity: 1,
    unit: "l",
    price: 4,
    date: new Date("2026-01-10T12:00:00Z"),
  });
  return { user, family, item, spare, stock, list, line, purchase };
}

describe("cross-family access through the services", () => {
  let a;
  let b;

  beforeEach(async () => {
    const currency = await Currency.create({
      name: "US Dollar",
      code: "USD",
      symbol: "$",
    });
    a = await seedFamily("Alice", currency);
    b = await seedFamily("Bob", currency);
  });

  // Each case is a call made as family A that names something owned by family B.
  const cases = [
    [
      "shoppingList.addItems into another family's list",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          shopping.addItems({
            familyId: a.family._id,
            items: [
              {
                shoppingListId: b.list._id,
                nameSnapshot: "Bread",
                quantity: 1,
                unit: "pcs",
              },
            ],
          }),
      }),
    ],
    [
      "shoppingList.addItems with another family's catalog item",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          shopping.addItems({
            familyId: a.family._id,
            items: [
              {
                shoppingListId: a.list._id,
                itemId: b.item._id,
                quantity: 1,
                unit: "l",
              },
            ],
          }),
      }),
    ],
    [
      "shoppingList.populateFromLowStock into another family's list",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          shopping.populateFromLowStock({
            familyId: a.family._id,
            shoppingListId: b.list._id,
            mergeExisting: true,
          }),
      }),
    ],
    [
      "shoppingList.updateList on another family's list",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          shopping.updateList({
            familyId: a.family._id,
            id: b.list._id,
            name: "Hijacked",
            isArchived: true,
          }),
      }),
    ],
    [
      "shoppingList.deleteList on another family's list",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          shopping.deleteList({ familyId: a.family._id, id: b.list._id }),
      }),
    ],
    [
      "shoppingList.updateItems on another family's line",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          shopping.updateItems({
            familyId: a.family._id,
            userId: a.user._id,
            updates: [{ id: b.line._id, checked: true, quantity: 99 }],
          }),
      }),
    ],
    [
      "shoppingList.deleteItems on another family's line",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          shopping.deleteItems({
            familyId: a.family._id,
            ids: [a.line._id, b.line._id],
          }),
      }),
    ],
    [
      "inventory.upsertStockForFamily for another family's item",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          inventory.upsertStockForFamily({
            familyId: a.family._id,
            userId: a.user._id,
            itemId: b.item._id,
            unit: "l",
            minThreshold: 1,
            currentQuantity: 50,
          }),
      }),
    ],
    [
      "inventory.adjustQuantity on another family's item",
      () => ({
        code: ERROR_CODES.INVENTORY_STOCK_NOT_FOUND,
        run: () =>
          inventory.adjustQuantity({
            familyId: a.family._id,
            userId: a.user._id,
            itemId: b.item._id,
            delta: 10,
            reason: "MANUAL_ADJUST",
          }),
      }),
    ],
    [
      "inventory.applyPurchaseToInventory for another family's purchase",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          inventory.applyPurchaseToInventory(
            b.purchase._id,
            a.family._id,
            a.user._id
          ),
      }),
    ],
    [
      "inventory.applyListCheckout for a line of another family's item",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          mongoose.connection.startSession().then((session) =>
            session
              .withTransaction(() =>
                inventory.applyListCheckout({
                  familyId: a.family._id,
                  userId: a.user._id,
                  line: {
                    _id: new mongoose.Types.ObjectId(),
                    shoppingListId: a.list._id,
                    itemId: b.spare._id,
                    unit: "l",
                    quantity: 5,
                  },
                  direction: 1,
                  session,
                })
              )
              .finally(() => session.endSession())
          ),
      }),
    ],
    [
      "purchaseService.createPurchases for another family's item",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          createPurchases({
            familyId: a.family._id,
            userId: a.user._id,
            purchases: [
              {
                itemId: b.item._id,
                quantity: 1,
                unit: "l",
                price: 3,
                date: new Date("2026-02-01T12:00:00Z"),
              },
            ],
          }),
      }),
    ],
    [
      "purchaseService.createPurchases for another family's item, applied to inventory",
      () => ({
        code: ERROR_CODES.RESOURCE_WRONG_FAMILY,
        run: () =>
          createPurchases({
            familyId: a.family._id,
            userId: a.user._id,
            purchases: [
              {
                itemId: b.item._id,
                quantity: 1,
                unit: "l",
                price: 3,
                date: new Date("2026-02-01T12:00:00Z"),
                applyToInventory: true,
              },
            ],
          }),
      }),
    ],
  ];

  it.each(cases)("refuses %s and changes nothing", async (_name, build) => {
    const { code, run } = build();
    const before = await snapshotAll();

    await expect(run()).rejects.toMatchObject({ code });

    expect(await snapshotAll()).toEqual(before);
  });

  it("inventory.listLowStock returns only the caller's own stock", async () => {
    const rows = await inventory.listLowStock(a.family._id);

    expect(rows.map((row) => String(row._id))).toEqual([String(a.stock._id)]);
  });

  it("populateFromLowStock fills a list with the caller's own low stock only", async () => {
    await shopping.populateFromLowStock({
      familyId: a.family._id,
      shoppingListId: a.list._id,
      mergeExisting: false,
    });

    const lines = await ShoppingListItem.find({ shoppingListId: a.list._id });
    expect(lines.map((line) => String(line.itemId))).not.toContain(
      String(b.item._id)
    );
    expect(
      await ShoppingListItem.countDocuments({ shoppingListId: b.list._id })
    ).toBe(1);
  });
});
