const { createSchema } = require("graphql-yoga");
const { graphql } = require("graphql");
const mongoose = require("mongoose");

const typeDefs = require("../schema");
const resolvers = require("../resolvers");
const {
  Item,
  User,
  InventoryStock,
  InventoryMovement,
} = require("../../database/schemas");
const createItemLoader = require("../../loaders/itemLoader");
const createIncomeTypeLoader = require("../../loaders/incomeTypeLoader");
const createUserLoader = require("../../loaders/userLoader");
const createCurrencyLoader = require("../../loaders/currencyLoader");

const schema = createSchema({ typeDefs, resolvers });

function buildContext() {
  return global.createMockContext({
    loaders: {
      itemLoader: createItemLoader(),
      incomeTypeLoader: createIncomeTypeLoader(),
      userLoader: createUserLoader(),
      currencyLoader: createCurrencyLoader(),
    },
  });
}

describe("Inventory → shopping list GraphQL flow (execute)", () => {
  it("upserts low stock, creates list, populate adds line, check-off books stock", async () => {
    const context = buildContext();
    const famId = context.auth.user.familyId;
    const userId = context.auth.user.id;

    await User.create({
      _id: new mongoose.Types.ObjectId(userId),
      firstName: "T",
      lastName: "U",
      email: "flow-test@example.com",
      password: "password12",
      familyId: new mongoose.Types.ObjectId(famId),
    });

    const item = await Item.create({
      familyId: famId,
      name: "LowItem",
      category: "Cat",
    });

    const upsertResult = await graphql({
      schema,
      source: `
        mutation ($input: UpsertInventoryStockInput!) {
          upsertInventoryStock(input: $input) {
            id
          }
        }
      `,
      contextValue: context,
      variableValues: {
        input: {
          itemId: item._id.toString(),
          unit: "kg",
          minThreshold: 10,
          currentQuantity: 2,
        },
      },
    });

    expect(upsertResult.errors).toBeUndefined();

    const listResult = await graphql({
      schema,
      source: `
        mutation {
          createShoppingList(input: { name: "Weekly" }) {
            id
          }
        }
      `,
      contextValue: context,
    });

    expect(listResult.errors).toBeUndefined();
    const listId = listResult.data.createShoppingList.id;

    const popResult = await graphql({
      schema,
      source: `
        mutation ($input: PopulateShoppingListFromLowStockInput!) {
          populateShoppingListFromLowStock(input: $input) {
            id
          }
        }
      `,
      contextValue: context,
      variableValues: {
        input: { shoppingListId: listId, mergeExisting: false },
      },
    });

    expect(popResult.errors).toBeUndefined();

    const getResult = await graphql({
      schema,
      source: `
        query ($id: ID!) {
          getShoppingList(id: $id) {
            items {
              nameSnapshot
              quantity
              unit
            }
          }
        }
      `,
      contextValue: context,
      variableValues: { id: listId },
    });

    expect(getResult.errors).toBeUndefined();
    expect(getResult.data.getShoppingList.items).toHaveLength(1);
    expect(getResult.data.getShoppingList.items[0].nameSnapshot).toBe(
      "LowItem"
    );
    expect(getResult.data.getShoppingList.items[0].quantity).toBe(8);
    expect(getResult.data.getShoppingList.items[0].unit).toBe("kg");

    const lineRows = await graphql({
      schema,
      source: `
        query ($id: ID!) {
          getShoppingList(id: $id) {
            items {
              id
            }
          }
        }
      `,
      contextValue: context,
      variableValues: { id: listId },
    });
    const lineId = lineRows.data.getShoppingList.items[0].id;

    const checkResult = await graphql({
      schema,
      source: `
        mutation ($updates: [UpdateShoppingListItemInput!]!) {
          updateShoppingListItems(updates: $updates) {
            id
            checked
          }
        }
      `,
      contextValue: context,
      variableValues: { updates: [{ id: lineId, checked: true }] },
    });

    expect(checkResult.errors).toBeUndefined();
    expect(checkResult.data.updateShoppingListItems[0].checked).toBe(true);
    const stock = await InventoryStock.findOne({ itemId: item._id }).setOptions(
      { skipTenantScope: true }
    );
    expect(stock.currentQuantity).toBe(10);
    const checkout = await InventoryMovement.find({
      itemId: item._id,
      reason: "LIST_CHECKOUT",
    }).setOptions({ skipTenantScope: true });
    expect(checkout).toHaveLength(1);
    expect(checkout[0].delta).toBe(8);
    expect(checkout[0].shoppingListItemId.toString()).toBe(lineId);
  });
});
