const User = require("../../database/schemas/User");
const Family = require("../../database/schemas/Family");
const Item = require("../../database/schemas/Item");
const Purchase = require("../../database/schemas/Purchase");
const Currency = require("../../database/schemas/Currency");
    const { getHome, getCategories, getUnits, findOrCreateItem, createPurchase } = require("../botService");

async function createLinkedFamilyUser() {
  const currency = await Currency.create({
    name: "Zloty",
    code: "PLN",
    symbol: "zł",
  });
  const owner = await User.create({
    firstName: "Anna",
    lastName: "Kowalska",
    email: `anna.${Date.now()}@example.com`,
    password: "securePassword123",
  });
  const family = await Family.create({
    name: "Test Family",
    ownerId: owner._id,
    currency: currency._id,
    timezone: "Europe/Warsaw",
  });
  owner.familyId = family._id;
  owner.telegramChatId = "998877";
  await owner.save();
  return { owner, family };
}

describe("botService", () => {
  it("returns zeroed home totals for a linked user", async () => {
    await createLinkedFamilyUser();
    const home = await getHome({ chatId: "998877" });
    expect(home.currency).toBe("zł");
    expect(home.hasFamily).toBe(true);
    expect(home.todayTotal).toBe(0);
    expect(home.thisMonthTotal).toBe(0);
    expect(home.lastMonthTotal).toBe(0);
    expect(home.todayIso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("creates a purchase with total price and zero discount", async () => {
    const { owner } = await createLinkedFamilyUser();
    const item = await findOrCreateItem({
      chatId: "998877",
      name: "Bread",
      category: "Food",
    });
    expect(item.existing).toBe(false);

    const created = await createPurchase({
      chatId: "998877",
      itemId: item.id,
      quantity: 2,
      unit: "pcs",
      price: 8,
      date: "2026-08-20",
      note: "",
    });

    expect(created.price).toBe(8);
    const stored = await Purchase.findById(created.id).setOptions({ skipTenantScope: true });
    expect(stored.discount).toBe(0);
    expect(stored.createdByUserId.toString()).toBe(owner._id.toString());
    expect(stored.quantity).toBe(2);

    const again = await findOrCreateItem({
      chatId: "998877",
      name: "Bread",
      category: "Food",
    });
    expect(again.existing).toBe(true);
    expect(again.id).toBe(item.id);
  });

  it("lists categories by purchase count, most used first", async () => {
    await createLinkedFamilyUser();
    const travel = await findOrCreateItem({
      chatId: "998877",
      name: "Ticket",
      category: "Travel",
    });
    const food = await findOrCreateItem({
      chatId: "998877",
      name: "Bread",
      category: "Food",
    });
    await createPurchase({
      chatId: "998877",
      itemId: food.id,
      quantity: 1,
      unit: "pcs",
      price: 4,
      date: "2026-08-20",
      note: "",
    });
    await createPurchase({
      chatId: "998877",
      itemId: food.id,
      quantity: 1,
      unit: "pcs",
      price: 4,
      date: "2026-08-21",
      note: "",
    });
    await createPurchase({
      chatId: "998877",
      itemId: travel.id,
      quantity: 1,
      unit: "pcs",
      price: 10,
      date: "2026-08-20",
      note: "",
    });

    const page = await getCategories({ chatId: "998877", page: 0 });
    expect(page.items[0]).toBe("Food");
    expect(page.items[1]).toBe("Travel");
  });

  it("always includes pcs in family units", async () => {
    await createLinkedFamilyUser();
    const item = await findOrCreateItem({
      chatId: "998877",
      name: "Milk",
      category: "Food",
    });
    await createPurchase({
      chatId: "998877",
      itemId: item.id,
      quantity: 1,
      unit: "ml",
      price: 3,
      date: "2026-08-20",
      note: "",
    });

    const { units } = await getUnits({ chatId: "998877" });
    expect(units[0]).toBe("pcs");
    expect(units).toContain("ml");
  });
});
