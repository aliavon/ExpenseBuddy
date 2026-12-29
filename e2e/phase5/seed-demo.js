// Seeds one verified owner with a family, a currency and one item (fake demo data) into the dev database.
// Run inside the server container. Copy it to /tmp: nodemon restarts the dev server for a new file in /home/app.
// docker cp <this file> expense-buddy-server:/tmp/seed-demo.js && docker exec expense-buddy-server node /tmp/seed-demo.js
const mongoose = require("/home/app/node_modules/mongoose");
const {
  Currency,
  User,
  Family,
  Item,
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
  console.log(
    JSON.stringify({
      userId: String(user._id),
      familyId: String(family._id),
      itemId: String(item._id),
    })
  );
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
