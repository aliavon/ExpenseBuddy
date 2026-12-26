const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const {
  User,
  Family,
  Item,
  Currency,
  Purchase,
  InventoryStock,
  InventoryMovement,
} = require("../../database/schemas");
const {
  INVENTORY_MOVEMENT_REASON,
} = require("../../constants/inventoryEnums");
const { createPurchase } = require("../botService");
const addPurchases = require("../../graphQL/resolvers/mutation/addPurchases");
const { applyPurchaseToInventory } = require("../../services/inventoryService");

const CHAT_ID = "445566";

async function setup() {
  const currency = await Currency.create({
    name: "Zloty",
    code: "PLN",
    symbol: "zł",
  });
  const owner = await User.create({
    firstName: "Anna",
    lastName: "K",
    email: `anna.${Date.now()}@example.com`,
    password: "securePassword123",
    roleInFamily: "OWNER",
  });
  const family = await Family.create({
    name: "Fam",
    ownerId: owner._id,
    currency: currency._id,
    timezone: "Europe/Warsaw",
  });
  await User.updateOne(
    { _id: owner._id },
    { familyId: family._id, telegramChatId: CHAT_ID }
  );
  const item = (name) =>
    Item.create({ familyId: family._id, name, category: "Food" });
  return { owner, family, item };
}

function graphqlContext(owner, family) {
  const context = global.createMockContext();
  context.auth = {
    ...context.auth,
    user: {
      ...owner.toObject(),
      id: owner._id.toString(),
      familyId: family._id,
    },
  };
  return context;
}

const stockOf = (familyId, itemId) =>
  InventoryStock.findOne({ familyId, itemId }).lean();
const movementsOf = (familyId, itemId) =>
  InventoryMovement.find({ familyId, itemId }).lean();

describe("a Telegram purchase reaches inventory like addPurchases", () => {
  it("books the same stock and movement as the GraphQL mutation", async () => {
    const { owner, family, item } = await setup();
    const viaChat = await item("ChatBread");
    const viaApp = await item("AppBread");

    const created = await createPurchase({
      chatId: CHAT_ID,
      itemId: String(viaChat._id),
      quantity: 3,
      unit: "pcs",
      price: 9,
      date: "2026-08-20",
      note: "",
    });
    await addPurchases(
      null,
      {
        purchases: [
          {
            itemId: String(viaApp._id),
            quantity: 3,
            unit: "pcs",
            price: 9,
            date: new Date("2026-08-20T12:00:00Z"),
            applyToInventory: true,
          },
        ],
      },
      graphqlContext(owner, family)
    );

    const chatStock = await stockOf(family._id, viaChat._id);
    const appStock = await stockOf(family._id, viaApp._id);
    expect(chatStock.currentQuantity).toBe(3);
    expect(chatStock.currentQuantity).toBe(appStock.currentQuantity);
    expect(chatStock.unit).toBe(appStock.unit);

    const [chatMove] = await movementsOf(family._id, viaChat._id);
    const [appMove] = await movementsOf(family._id, viaApp._id);
    expect(chatMove.reason).toBe(INVENTORY_MOVEMENT_REASON.PURCHASE);
    expect(chatMove.delta).toBe(appMove.delta);
    expect(chatMove.resultingQuantity).toBe(appMove.resultingQuantity);
    expect(String(chatMove.purchaseId)).toBe(created.id);
    expect(String(chatMove.createdByUserId)).toBe(String(owner._id));
    expect(created.inventoryApplied).toBe(true);
  });

  it("adds to existing stock and applying the same purchase again changes nothing", async () => {
    const { owner, family, item } = await setup();
    const bread = await item("Bread");
    const buy = () =>
      createPurchase({
        chatId: CHAT_ID,
        itemId: String(bread._id),
        quantity: 2,
        unit: "pcs",
        price: 6,
        date: "2026-08-20",
        note: "",
      });

    const first = await buy();
    await buy();
    expect((await stockOf(family._id, bread._id)).currentQuantity).toBe(4);

    await applyPurchaseToInventory(first.id, family._id, owner._id);
    await applyPurchaseToInventory(first.id, family._id, owner._id);

    expect((await stockOf(family._id, bread._id)).currentQuantity).toBe(4);
    expect(await movementsOf(family._id, bread._id)).toHaveLength(2);
  });

  it("keeps the purchase and says so when the stock is kept in another unit", async () => {
    const { family, item } = await setup();
    const flour = await item("Flour");
    await InventoryStock.create({
      familyId: family._id,
      itemId: flour._id,
      currentQuantity: 5,
      unit: "kg",
      minThreshold: 0,
      lastAdjustedByUserId: new mongoose.Types.ObjectId(),
    });

    const created = await createPurchase({
      chatId: CHAT_ID,
      itemId: String(flour._id),
      quantity: 2,
      unit: "pcs",
      price: 6,
      date: "2026-08-20",
      note: "",
    });

    expect(created.inventoryApplied).toBe(false);
    expect(created.inventoryError).toMatch(/unit/i);
    expect(
      await Purchase.countDocuments({ familyId: family._id, itemId: flour._id })
    ).toBe(1);
    expect((await stockOf(family._id, flour._id)).currentQuantity).toBe(5);
    expect(await movementsOf(family._id, flour._id)).toHaveLength(0);
  });
});

describe("one place builds purchases", () => {
  const read = (relative) =>
    fs.readFileSync(path.join(__dirname, "..", "..", relative), "utf8");

  it("botService and the addPurchases resolver call purchaseService and do not build Purchase documents", () => {
    for (const file of [
      "telegram/botService.js",
      "graphQL/resolvers/mutation/addPurchases.js",
    ]) {
      const source = read(file);
      expect(source).toMatch(/purchaseService/);
      expect(source).not.toMatch(/Purchase\.(create|insertMany)\(/);
      expect(source).not.toMatch(/new Purchase\(/);
    }
  });
});
