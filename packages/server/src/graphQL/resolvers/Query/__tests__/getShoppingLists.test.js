const getShoppingLists = require("../getShoppingLists");
const { ShoppingList } = require("../../../../database/schemas");

describe("getShoppingLists resolver", () => {
  beforeEach(async () => {
    await ShoppingList.deleteMany({}, { skipTenantScope: true });
  });

  it("returns lists for authenticated family", async () => {
    const context = global.createMockContext();
    await ShoppingList.create({
      familyId: context.auth.user.familyId,
      name: "A",
      createdByUserId: context.auth.user.id,
    });

    const lists = await getShoppingLists(null, {}, context);
    expect(lists).toHaveLength(1);
    expect(lists[0].name).toBe("A");
  });
});
