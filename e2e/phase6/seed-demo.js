// Seeds one verified owner with a family, a currency, one item, one purchase, one income record and a
// low-stock inventory line (fake demo data) into the dev database.
// Run inside the server container: docker exec <server> node /home/app/seed-demo.js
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
} = require("/home/app/src/database/schemas");

(async () => {
  await mongoose.connect(process.env.DATABASE_HOST);
  const currency = await Currency.create({
    name: "Polish Zloty",
    code: "PLN",
    symbol: "zl",
  });
  const user = await User.create({
    firstName: "Demo",
    lastName: "Owner",
    email: "demo.owner@example.com",
    password: "DemoPass123!",
    isEmailVerified: true,
    roleInFamily: "OWNER",
  });
  const family = await Family.create({
    name: "Demo Family",
    ownerId: user._id,
    currency: currency._id,
  });
  user.familyId = family._id;
  await user.save();
  const item = await Item.create({
    familyId: family._id,
    name: "Milk",
    category: "Dairy",
  });
  await Purchase.create({
    familyId: family._id,
    createdByUserId: user._id,
    itemId: item._id,
    quantity: 2,
    unit: "L",
    price: 12345.5,
    discount: 0,
    date: new Date(),
  });
  const type = await IncomeType.create({ familyId: family._id, name: "Salary" });
  await FamilyIncome.create({
    familyId: family._id,
    date: new Date(),
    amount: 5000,
    typeId: type._id,
    contributorId: user._id,
    currencyId: currency._id,
  });
  await InventoryStock.create({
    familyId: family._id,
    itemId: item._id,
    currentQuantity: 2,
    unit: "L",
    minThreshold: 5,
  });
  console.log(JSON.stringify({ userId: String(user._id), familyId: String(family._id) }));
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
