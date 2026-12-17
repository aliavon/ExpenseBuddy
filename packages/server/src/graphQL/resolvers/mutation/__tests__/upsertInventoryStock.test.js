const upsertInventoryStock = require("../upsertInventoryStock");
const {
  Item,
  InventoryStock,
  InventoryMovement,
} = require("../../../../database/schemas");

describe("upsertInventoryStock resolver", () => {
  beforeEach(async () => {
    await Item.deleteMany({});
    await InventoryStock.deleteMany({});
    await InventoryMovement.deleteMany({});
  });

  it("creates stock via service", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const item = await Item.create({
      familyId: famId,
      name: "Salt",
      category: "Pantry",
    });

    const stock = await upsertInventoryStock(
      null,
      {
        input: {
          itemId: item._id.toString(),
          unit: "kg",
          minThreshold: 1,
          currentQuantity: 2,
        },
      },
      context
    );

    expect(stock.currentQuantity).toBe(2);
    expect(stock.unit).toBe("kg");
  });
});
