const mongoose = require("mongoose");
const {
  User,
  Family,
  Currency,
  Purchase,
  FamilyIncome,
  IncomeType,
  Item,
  InventoryMovement,
  InventoryStock,
  ShoppingList,
  ShoppingListItem,
} = require("../index");
const {
  backfillFamilyIds,
} = require("../../../../scripts/backfill-family-ids");

const oid = () => new mongoose.Types.ObjectId();
const SKIP = { skipTenantScope: true };
const silent = { log: () => {} };

// Rows are written through the raw driver: they are the legacy rows that have no familyId,
// which the schema no longer allows to be created
const insert = (Model, doc) =>
  Model.collection.insertOne({
    createdAt: new Date(),
    updatedAt: new Date(),
    ...doc,
  });
const familyOf = async (Model, id) =>
  (await Model.findById(id).setOptions(SKIP).lean()).familyId;

describe("backfillFamilyIds", () => {
  let famA;
  let famB;
  let userA;
  let userB;
  let loner; // a user without a family
  let ids;

  beforeEach(async () => {
    await Promise.all(
      [
        User,
        Family,
        Currency,
        Purchase,
        FamilyIncome,
        IncomeType,
        Item,
        InventoryMovement,
        InventoryStock,
        ShoppingList,
        ShoppingListItem,
      ].map((M) => M.deleteMany({}, SKIP))
    );
    famA = oid();
    famB = oid();
    const mk = (n, familyId) =>
      User.create({
        firstName: n,
        lastName: "T",
        email: `${n}@example.com`,
        password: "Str0ng!Passw0rd",
        familyId,
      });
    userA = await mk("a", famA);
    userB = await mk("b", famB);
    loner = await mk("loner", null);

    ids = Object.fromEntries(
      [
        "pBy",
        "pNoUser",
        "pLoner",
        "inc",
        "list",
        "mvUser",
        "mvPurchase",
        "stock",
        "itemOne",
        "itemShared",
        "itemUnused",
        "type",
        "typeShared",
      ].map((k) => [k, oid()])
    );
    const it = {
      one: ids.itemOne,
      shared: ids.itemShared,
      unused: ids.itemUnused,
    };

    await insert(Purchase, {
      _id: ids.pBy,
      createdByUserId: userA._id,
      itemId: it.one,
      quantity: 1,
      unit: "kg",
      price: 1,
      date: new Date(),
    });
    await insert(Purchase, {
      _id: ids.pNoUser,
      itemId: it.shared,
      quantity: 1,
      unit: "kg",
      price: 1,
      date: new Date(),
    });
    await insert(Purchase, {
      _id: ids.pLoner,
      createdByUserId: loner._id,
      itemId: it.shared,
      quantity: 1,
      unit: "kg",
      price: 1,
      date: new Date(),
    });
    await insert(Purchase, {
      createdByUserId: userB._id,
      itemId: it.shared,
      quantity: 1,
      unit: "kg",
      price: 1,
      date: new Date(),
    });
    await insert(Purchase, {
      createdByUserId: userA._id,
      itemId: it.shared,
      quantity: 1,
      unit: "kg",
      price: 1,
      date: new Date(),
    });
    await insert(FamilyIncome, {
      _id: ids.inc,
      contributorId: userB._id,
      typeId: ids.type,
      amount: 5,
      periodicity: "MONTHLY",
      currencyId: oid(),
      date: new Date(),
    });
    await insert(FamilyIncome, {
      contributorId: userA._id,
      typeId: ids.typeShared,
      amount: 5,
      periodicity: "MONTHLY",
      currencyId: oid(),
      date: new Date(),
    });
    await insert(FamilyIncome, {
      contributorId: userB._id,
      typeId: ids.typeShared,
      amount: 5,
      periodicity: "MONTHLY",
      currencyId: oid(),
      date: new Date(),
    });
    await insert(ShoppingList, {
      _id: ids.list,
      name: "L",
      createdByUserId: userA._id,
    });
    await insert(InventoryMovement, {
      _id: ids.mvUser,
      itemId: it.one,
      delta: 1,
      reason: "INITIAL",
      createdByUserId: userA._id,
    });
    await insert(InventoryMovement, {
      _id: ids.mvPurchase,
      itemId: it.one,
      delta: 1,
      reason: "PURCHASE",
      purchaseId: ids.pBy,
    });
    await insert(InventoryStock, {
      _id: ids.stock,
      itemId: it.one,
      currentQuantity: 1,
      unit: "kg",
    });
    await insert(Item, { _id: it.one, name: "one", category: "x" });
    await insert(Item, { _id: it.shared, name: "shared", category: "x" });
    await insert(Item, { _id: it.unused, name: "unused", category: "x" });
    await insert(IncomeType, { _id: ids.type, name: "t" });
    await insert(IncomeType, { _id: ids.typeShared, name: "ts" });
  });

  const snapshot = async () =>
    JSON.stringify(
      await Promise.all(
        [
          Purchase,
          FamilyIncome,
          IncomeType,
          Item,
          InventoryMovement,
          InventoryStock,
          ShoppingList,
        ].map((M) => M.find({}).setOptions(SKIP).sort({ _id: 1 }).lean())
      )
    );

  it("changes nothing in a dry run but reports what it would do", async () => {
    const before = await snapshot();

    const report = await backfillFamilyIds({ apply: false, ...silent });

    expect(await snapshot()).toBe(before);
    expect(report.linked.Purchase).toBe(3);
    expect(report.linked.FamilyIncome).toBe(3);
  });

  it("links rows through the user who created them", async () => {
    await backfillFamilyIds({ apply: true, ...silent });

    expect(String(await familyOf(Purchase, ids.pBy))).toBe(String(famA));
    expect(String(await familyOf(FamilyIncome, ids.inc))).toBe(String(famB));
    expect(String(await familyOf(ShoppingList, ids.list))).toBe(String(famA));
    expect(String(await familyOf(InventoryMovement, ids.mvUser))).toBe(
      String(famA)
    );
  });

  it("links a movement through its purchase and a stock or item through what uses it", async () => {
    await backfillFamilyIds({ apply: true, ...silent });

    expect(String(await familyOf(InventoryMovement, ids.mvPurchase))).toBe(
      String(famA)
    );
    expect(String(await familyOf(Item, ids.itemOne))).toBe(String(famA));
    expect(String(await familyOf(InventoryStock, ids.stock))).toBe(
      String(famA)
    );
    expect(String(await familyOf(IncomeType, ids.type))).toBe(String(famB));
  });

  it("lists rows it cannot link, with a reason, and leaves them alone", async () => {
    const report = await backfillFamilyIds({ apply: true, ...silent });

    const reasons = (name) =>
      Object.fromEntries(report.unlinkable[name].map((u) => [u.id, u.reason]));
    expect(reasons("Purchase")[String(ids.pNoUser)]).toMatch(
      /no createdByUserId/
    );
    expect(reasons("Purchase")[String(ids.pLoner)]).toMatch(
      /user has no family/
    );
    expect(reasons("Item")[String(ids.itemShared)]).toMatch(
      /used by 2 families/
    );
    expect(reasons("Item")[String(ids.itemUnused)]).toMatch(/not used/);
    expect(reasons("IncomeType")[String(ids.typeShared)]).toMatch(
      /used by 2 families/
    );
    expect(await familyOf(Purchase, ids.pNoUser)).toBeFalsy();
    expect(await familyOf(Item, ids.itemShared)).toBeFalsy();
  });

  it("a dry run reports exactly what an apply then does", async () => {
    const dry = await backfillFamilyIds({ apply: false, ...silent });
    const applied = await backfillFamilyIds({ apply: true, ...silent });

    expect(applied).toEqual(dry);
  });

  it("changes nothing the second time", async () => {
    await backfillFamilyIds({ apply: true, ...silent });
    const after = await snapshot();

    const second = await backfillFamilyIds({ apply: true, ...silent });

    expect(second.linked).toEqual({});
    expect(await snapshot()).toBe(after);
  });

  it("never overwrites a row that already has a family", async () => {
    await Purchase.collection.updateOne(
      { _id: ids.pBy },
      { $set: { familyId: famB } }
    );

    await backfillFamilyIds({ apply: true, ...silent });

    expect(String(await familyOf(Purchase, ids.pBy))).toBe(String(famB));
  });
});
