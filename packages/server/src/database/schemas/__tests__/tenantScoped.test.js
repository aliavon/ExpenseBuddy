const mongoose = require("mongoose");
const {
  Purchase,
  FamilyIncome,
  IncomeType,
  Item,
  InventoryMovement,
  InventoryStock,
  ShoppingList,
} = require("../index");
const { namesFamily } = require("../../plugins/tenantScoped");

const familyA = new mongoose.Types.ObjectId();
const familyB = new mongoose.Types.ObjectId();
const oid = () => new mongoose.Types.ObjectId();
const SKIP = { skipTenantScope: true };

// A valid document for each model, without familyId
const MODELS = [
  [
    "Purchase",
    Purchase,
    () => ({
      itemId: oid(),
      quantity: 1,
      unit: "kg",
      price: 1,
      date: new Date(),
    }),
  ],
  [
    "FamilyIncome",
    FamilyIncome,
    () => ({
      date: new Date(),
      amount: 10,
      typeId: oid(),
      contributorId: oid(),
      periodicity: "MONTHLY",
      currencyId: oid(),
    }),
  ],
  ["IncomeType", IncomeType, () => ({ name: `Type ${oid()}` })],
  ["Item", Item, () => ({ name: `Item ${oid()}`, category: "Food" })],
  [
    "InventoryMovement",
    InventoryMovement,
    () => ({ itemId: oid(), delta: 1, reason: "MANUAL_ADJUST" }),
  ],
  [
    "InventoryStock",
    InventoryStock,
    () => ({ itemId: oid(), currentQuantity: 1, unit: "kg" }),
  ],
  [
    "ShoppingList",
    ShoppingList,
    () => ({ name: "List", createdByUserId: oid() }),
  ],
];

describe.each(MODELS)("%s is tenant scoped", (name, Model, make) => {
  beforeEach(async () => {
    await Model.deleteMany({}, SKIP);
  });

  it("cannot be created without a familyId", async () => {
    const error = await Model.create(make()).catch((e) => e);

    expect(error.name).toBe("ValidationError");
    expect(error.errors.familyId).toBeDefined();
  });

  it("can be created with a familyId", async () => {
    const doc = await Model.create({ ...make(), familyId: familyA });

    expect(String(doc.familyId)).toBe(String(familyA));
  });

  it.each([
    ["find", (M) => M.find({})],
    ["find by another field", (M) => M.find({ _id: oid() })],
    ["findOne", (M) => M.findOne({})],
    ["findById", (M) => M.findById(oid())],
    ["countDocuments", (M) => M.countDocuments({})],
    [
      "updateMany",
      (M) => M.updateMany({}, { $set: { updatedAt: new Date() } }),
    ],
    ["deleteOne", (M) => M.deleteOne({ _id: oid() })],
    ["deleteMany", (M) => M.deleteMany({})],
    ["findOneAndUpdate", (M) => M.findOneAndUpdate({ _id: oid() }, {})],
    ["distinct", (M) => M.distinct("_id", {})],
    ["a null familyId", (M) => M.find({ familyId: null })],
    ["an undefined familyId", (M) => M.find({ familyId: undefined })],
    [
      "an $or with a familyId in one branch",
      (M) => M.find({ $or: [{ familyId: familyA }, { _id: oid() }] }),
    ],
  ])("a query without a familyId throws: %s", async (_label, run) => {
    await expect(run(Model)).rejects.toThrow(
      new RegExp(`${name}\\.\\w+ was called without a familyId filter`)
    );
  });

  it("an aggregate that does not start with a familyId match throws", async () => {
    await expect(Model.aggregate([{ $match: {} }])).rejects.toThrow(
      /without a familyId filter/
    );
    await expect(Model.aggregate([{ $group: { _id: null } }])).rejects.toThrow(
      /without a familyId filter/
    );
  });

  it("queries that name a family run and see only that family", async () => {
    await Model.create({ ...make(), familyId: familyA });
    await Model.create({ ...make(), familyId: familyB });

    expect(await Model.find({ familyId: familyA })).toHaveLength(1);
    expect(await Model.countDocuments({ familyId: familyB })).toBe(1);
    expect(
      await Model.find({
        $and: [{ familyId: familyA }, { _id: { $ne: oid() } }],
      })
    ).toHaveLength(1);
    expect(
      await Model.aggregate([{ $match: { familyId: familyA } }])
    ).toHaveLength(1);
  });

  it("skipTenantScope lets a query through", async () => {
    await Model.create({ ...make(), familyId: familyA });
    await Model.create({ ...make(), familyId: familyB });

    expect(await Model.find({}).setOptions(SKIP)).toHaveLength(2);
    expect(await Model.deleteMany({}, SKIP)).toMatchObject({ deletedCount: 2 });
    await Model.create({ ...make(), familyId: familyA });
    expect(await Model.aggregate([{ $match: {} }]).option(SKIP)).toHaveLength(
      1
    );
  });
});

describe("namesFamily", () => {
  it("accepts a top-level familyId and one inside $and", () => {
    expect(namesFamily({ familyId: familyA })).toBe(true);
    expect(namesFamily({ $and: [{ x: 1 }, { familyId: familyA }] })).toBe(true);
  });

  it("rejects null, undefined, $or and empty filters", () => {
    expect(namesFamily({ familyId: null })).toBe(false);
    expect(namesFamily({ familyId: undefined })).toBe(false);
    expect(namesFamily({ $or: [{ familyId: familyA }] })).toBe(false);
    expect(namesFamily({})).toBe(false);
    expect(namesFamily(undefined)).toBe(false);
  });
});
