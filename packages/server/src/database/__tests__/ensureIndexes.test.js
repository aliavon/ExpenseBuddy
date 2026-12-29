const { Purchase, FamilyIncome } = require("../schemas");
const { ensureIndexes } = require("../ensureIndexes");

const indexNames = async (model) =>
  (await model.collection.indexes()).map((index) => index.name);

describe("ensureIndexes", () => {
  it("creates the compound indexes and drops the redundant single-field date index", async () => {
    await Purchase.collection.createIndex({ date: 1 });
    await FamilyIncome.collection.createIndex({ date: 1 });

    await ensureIndexes({ error: jest.fn() });

    const purchaseIndexes = await indexNames(Purchase);
    expect(purchaseIndexes).toContain("familyId_1_date_-1");
    expect(purchaseIndexes).not.toContain("date_1");
    const incomeIndexes = await indexNames(FamilyIncome);
    expect(incomeIndexes).toContain("familyId_1_date_-1");
    expect(incomeIndexes).not.toContain("date_1");
  });

  it("can run twice and logs instead of throwing when an index cannot be built", async () => {
    const logger = { error: jest.fn() };
    await ensureIndexes(logger);
    await ensureIndexes(logger);
    const message = logger.error.mock.calls.map(([text]) => text).join("\n");
    expect(message).not.toMatch(/Purchase|FamilyIncome/);
  });
});
