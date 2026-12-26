const getInventoryMovements = require("../getInventoryMovements");
const {
  Item,
  InventoryMovement,
} = require("../../../../database/schemas");
const { INVENTORY_MOVEMENT_REASON } = require("../../../../constants/inventoryEnums");

describe("getInventoryMovements resolver", () => {
  beforeEach(async () => {
    await Item.deleteMany({}, { skipTenantScope: true });
    await InventoryMovement.deleteMany({}, { skipTenantScope: true });
  });

  it("returns movements for family ordered by createdAt desc by default", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const item = await Item.create({
      familyId: famId,
      name: "M",
      category: "X",
    });
    const older = new Date("2024-06-01T12:00:00.000Z");
    const newer = new Date("2024-07-01T12:00:00.000Z");
    await InventoryMovement.create({
      familyId: famId,
      itemId: item._id,
      delta: 1,
      reason: INVENTORY_MOVEMENT_REASON.INITIAL,
      createdAt: older,
    });
    await InventoryMovement.create({
      familyId: famId,
      itemId: item._id,
      delta: -1,
      reason: INVENTORY_MOVEMENT_REASON.CONSUMPTION,
      createdAt: newer,
    });

    const result = await getInventoryMovements(
      null,
      { pagination: { page: 1, limit: 10 } },
      context
    );

    expect(result.items).toHaveLength(2);
    expect(result.items[0].createdAt.getTime()).toBeGreaterThanOrEqual(
      result.items[1].createdAt.getTime()
    );
  });

  it("filters by itemId", async () => {
    const context = global.createMockContext();
    const famId = context.auth.user.familyId;
    const i1 = await Item.create({
      familyId: famId,
      name: "A",
      category: "X",
    });
    const i2 = await Item.create({
      familyId: famId,
      name: "B",
      category: "X",
    });
    await InventoryMovement.create({
      familyId: famId,
      itemId: i1._id,
      delta: 1,
      reason: INVENTORY_MOVEMENT_REASON.INITIAL,
    });
    await InventoryMovement.create({
      familyId: famId,
      itemId: i2._id,
      delta: 1,
      reason: INVENTORY_MOVEMENT_REASON.INITIAL,
    });

    const result = await getInventoryMovements(
      null,
      {
        filters: { itemId: i1._id.toString() },
        pagination: { page: 1, limit: 10 },
      },
      context
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0].itemId.toString()).toBe(i1._id.toString());
  });
});
