const mongoose = require("mongoose");
const createShoppingList = require("../createShoppingList");
const addShoppingListItems = require("../addShoppingListItems");
const updateShoppingList = require("../updateShoppingList");
const deleteShoppingList = require("../deleteShoppingList");
const deleteShoppingListItems = require("../deleteShoppingListItems");
const populateShoppingListFromLowStock = require("../populateShoppingListFromLowStock");
const {
  ShoppingList,
  ShoppingListItem,
} = require("../../../../database/schemas");
const ERROR_CODES = require("../../../../constants/errorCodes");

describe("shopping list resolvers keep family isolation", () => {
  const noFamilyContext = () => {
    const context = global.createMockContext();
    context.auth.family = null;
    return context;
  };

  describe("without a family membership", () => {
    const listId = () => new mongoose.Types.ObjectId().toString();
    const cases = {
      createShoppingList: (ctx) =>
        createShoppingList(null, { input: { name: "x" } }, ctx),
      addShoppingListItems: (ctx) =>
        addShoppingListItems(
          null,
          {
            items: [
              {
                shoppingListId: listId(),
                nameSnapshot: "x",
                quantity: 1,
                unit: "u",
              },
            ],
          },
          ctx
        ),
      updateShoppingList: (ctx) =>
        updateShoppingList(null, { input: { id: listId(), name: "x" } }, ctx),
      deleteShoppingList: (ctx) =>
        deleteShoppingList(null, { id: listId() }, ctx),
      deleteShoppingListItems: (ctx) =>
        deleteShoppingListItems(null, { ids: [listId()] }, ctx),
      populateShoppingListFromLowStock: (ctx) =>
        populateShoppingListFromLowStock(
          null,
          { input: { shoppingListId: listId(), mergeExisting: false } },
          ctx
        ),
    };

    it.each(Object.keys(cases))("%s rejects", async (name) => {
      await expect(cases[name](noFamilyContext())).rejects.toThrow(
        "Family membership required"
      );
      expect(
        await ShoppingList.countDocuments().setOptions({
          skipTenantScope: true,
        })
      ).toBe(0);
    });
  });

  describe("against another family's list", () => {
    let context;
    let alienList;
    let alienLine;

    beforeEach(async () => {
      context = global.createMockContext();
      alienList = await ShoppingList.create({
        familyId: new mongoose.Types.ObjectId(),
        name: "Alien",
      });
      alienLine = await ShoppingListItem.create({
        shoppingListId: alienList._id,
        nameSnapshot: "Alien milk",
        quantity: 1,
        unit: "L",
      });
    });

    const wrongFamily = { code: ERROR_CODES.RESOURCE_WRONG_FAMILY };

    it("addShoppingListItems rejects and adds nothing", async () => {
      await expect(
        addShoppingListItems(
          null,
          {
            items: [
              {
                shoppingListId: alienList._id.toString(),
                nameSnapshot: "Intruder",
                quantity: 1,
                unit: "u",
              },
            ],
          },
          context
        )
      ).rejects.toMatchObject(wrongFamily);
      expect(
        await ShoppingListItem.countDocuments({ shoppingListId: alienList._id })
      ).toBe(1);
    });

    it("updateShoppingList rejects and keeps the name", async () => {
      await expect(
        updateShoppingList(
          null,
          { input: { id: alienList._id.toString(), name: "Hijacked" } },
          context
        )
      ).rejects.toMatchObject(wrongFamily);
      expect(
        (
          await ShoppingList.findById(alienList._id).setOptions({
            skipTenantScope: true,
          })
        ).name
      ).toBe("Alien");
    });

    it("deleteShoppingList rejects and keeps the list and its lines", async () => {
      await expect(
        deleteShoppingList(null, { id: alienList._id.toString() }, context)
      ).rejects.toMatchObject(wrongFamily);
      expect(
        await ShoppingList.countDocuments({ _id: alienList._id }).setOptions({
          skipTenantScope: true,
        })
      ).toBe(1);
      expect(
        await ShoppingListItem.countDocuments({ shoppingListId: alienList._id })
      ).toBe(1);
    });

    it("deleteShoppingListItems rejects and keeps the line", async () => {
      await expect(
        deleteShoppingListItems(
          null,
          { ids: [alienLine._id.toString()] },
          context
        )
      ).rejects.toMatchObject(wrongFamily);
      expect(
        await ShoppingListItem.countDocuments({ _id: alienLine._id })
      ).toBe(1);
    });

    it("populateShoppingListFromLowStock rejects and adds nothing", async () => {
      await expect(
        populateShoppingListFromLowStock(
          null,
          {
            input: {
              shoppingListId: alienList._id.toString(),
              mergeExisting: false,
            },
          },
          context
        )
      ).rejects.toMatchObject(wrongFamily);
      expect(
        await ShoppingListItem.countDocuments({ shoppingListId: alienList._id })
      ).toBe(1);
    });
  });
});
