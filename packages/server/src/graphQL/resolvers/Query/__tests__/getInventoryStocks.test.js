const getInventoryStocks = require("../getInventoryStocks");
const {
  Item,
  InventoryStock,
} = require("../../../../database/schemas");

describe("getInventoryStocks resolver", () => {
  beforeEach(async () => {
    await Item.deleteMany({}, { skipTenantScope: true });
    await InventoryStock.deleteMany({}, { skipTenantScope: true });
  });

  it("returns paginated stocks for family", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const item = await Item.create({
      familyId: famId,
      name: "Rice",
      category: "Pantry",
    });
    await InventoryStock.create({
      familyId: famId,
      itemId: item._id,
      currentQuantity: 4,
      unit: "kg",
      minThreshold: 1,
    });

    const result = await getInventoryStocks(
      null,
      { pagination: { page: 1, limit: 10 } },
      context
    );

    expect(result.items).toHaveLength(1);
    expect(result.pagination.totalCount).toBe(1);
  });

  it("filters lowStockOnly", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const i1 = await Item.create({
      familyId: famId,
      name: "Low",
      category: "A",
    });
    const i2 = await Item.create({
      familyId: famId,
      name: "Ok",
      category: "B",
    });
    await InventoryStock.create({
      familyId: famId,
      itemId: i1._id,
      currentQuantity: 1,
      unit: "u",
      minThreshold: 5,
    });
    await InventoryStock.create({
      familyId: famId,
      itemId: i2._id,
      currentQuantity: 10,
      unit: "u",
      minThreshold: 1,
    });

    const result = await getInventoryStocks(
      null,
      {
        filters: { lowStockOnly: true },
        pagination: { page: 1, limit: 10 },
      },
      context
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0].itemId.toString()).toBe(i1._id.toString());
  });

  it("filters by category", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const i1 = await Item.create({
      familyId: famId,
      name: "InCat",
      category: "Snacks",
    });
    const i2 = await Item.create({
      familyId: famId,
      name: "Other",
      category: "Drinks",
    });
    await InventoryStock.create({
      familyId: famId,
      itemId: i1._id,
      currentQuantity: 1,
      unit: "u",
      minThreshold: 0,
    });
    await InventoryStock.create({
      familyId: famId,
      itemId: i2._id,
      currentQuantity: 1,
      unit: "u",
      minThreshold: 0,
    });

    const result = await getInventoryStocks(
      null,
      {
        filters: { category: "Snacks" },
        pagination: { page: 1, limit: 10 },
      },
      context
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0].itemId.toString()).toBe(i1._id.toString());
  });
});
