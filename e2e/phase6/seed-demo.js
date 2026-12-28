// Seeds one verified owner with a family, a currency, one item, one purchase, one income record, a
// low-stock inventory line and a shopping list with one line (fake demo data) into the dev database.
// Safe to run again: every record is looked up first and only created when missing.
// Run inside the server container. Copy it to /tmp: nodemon restarts the dev server for a new file in /home/app.
// docker cp <this file> expense-buddy-server:/tmp/seed-demo.js && docker exec expense-buddy-server node /tmp/seed-demo.js
const mongoose = require("/home/app/node_modules/mongoose");
const {
  Currency,
  User,
  Family,
  Item,
  Purchase,
  IncomeType,
  FamilyIncome,
  InventoryStock,
  ShoppingList,
  ShoppingListItem,
} = require("/home/app/src/database/schemas");

// the lookup has no familyId yet on the first run, so it skips the tenant scope on purpose
const findOrCreate = async (Model, filter, data) =>
  (await Model.findOne(filter).setOptions({ skipTenantScope: true })) ||
  Model.create({ ...filter, ...data });

(async () => {
  await mongoose.connect(process.env.DATABASE_HOST);
  const currency = await findOrCreate(Currency, { code: "PLN" }, { name: "Polish Zloty", symbol: "zl" });
  const user = await findOrCreate(
    User,
    { email: "demo.owner@example.com" },
    {
      firstName: "Demo",
      lastName: "Owner",
      password: "DemoPass123!",
      isEmailVerified: true,
      roleInFamily: "OWNER",
    }
  );
  const family = await findOrCreate(Family, { name: "Demo Family" }, { ownerId: user._id, currency: currency._id });
  if (!user.familyId) {
    user.familyId = family._id;
    await user.save();
  }
  const item = await findOrCreate(Item, { familyId: family._id, name: "Milk" }, { category: "Dairy" });
  await findOrCreate(
    Purchase,
    { familyId: family._id, itemId: item._id },
    { createdByUserId: user._id, quantity: 2, unit: "L", price: 12345.5, discount: 0, date: new Date() }
  );
  const type = await findOrCreate(IncomeType, { familyId: family._id, name: "Salary" }, {});
  await findOrCreate(
    FamilyIncome,
    { familyId: family._id, typeId: type._id },
    { date: new Date(), amount: 5000, contributorId: user._id, currencyId: currency._id }
  );
  await findOrCreate(
    InventoryStock,
    { familyId: family._id, itemId: item._id },
    { currentQuantity: 2, unit: "L", minThreshold: 5 }
  );
  const list = await findOrCreate(
    ShoppingList,
    { familyId: family._id, name: "Weekly shopping" },
    { createdByUserId: user._id }
  );
  await findOrCreate(
    ShoppingListItem,
    { shoppingListId: list._id, itemId: item._id },
    { nameSnapshot: "Milk", quantity: 3, unit: "L" }
  );
  console.log(JSON.stringify({ userId: String(user._id), familyId: String(family._id), listId: String(list._id) }));
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
