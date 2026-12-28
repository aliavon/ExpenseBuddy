const adjustInventoryQuantity = require("../adjustInventoryQuantity");
const upsertInventoryStock = require("../upsertInventoryStock");
const {
  Item,
  InventoryStock,
  InventoryMovement,
} = require("../../../../database/schemas");
const {
  INVENTORY_MOVEMENT_REASON,
} = require("../../../../constants/inventoryEnums");

describe("adjustInventoryQuantity resolver", () => {
  beforeEach(async () => {
    await Item.deleteMany({}, { skipTenantScope: true });
    await InventoryStock.deleteMany({}, { skipTenantScope: true });
    await InventoryMovement.deleteMany({}, { skipTenantScope: true });
  });

  it("adjusts quantity after upsert", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const item = await Item.create({
      familyId: famId,
      name: "Water",
      category: "Drinks",
    });

    await upsertInventoryStock(
      null,
      {
        input: {
          itemId: item._id.toString(),
          unit: "L",
          minThreshold: 0,
          currentQuantity: 5,
        },
      },
      context
    );

    const stock = await adjustInventoryQuantity(
      null,
      {
        input: {
          itemId: item._id.toString(),
          delta: -2,
          reason: INVENTORY_MOVEMENT_REASON.CONSUMPTION,
          note: "",
        },
      },
      context
    );

    expect(stock.currentQuantity).toBe(3);
  });
});
