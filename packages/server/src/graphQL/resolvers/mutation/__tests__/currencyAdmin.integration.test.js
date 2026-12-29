const mongoose = require("mongoose");
const createCurrencies = require("../createCurrencies");
const updateCurrencies = require("../updateCurrencies");
const deleteCurrencies = require("../deleteCurrencies");
const { Currency, Family } = require("../../../../database/schemas");

describe("global currency mutations are for system administrators only", () => {
  const asUser = (overrides) =>
    global.createMockContext({
      auth: {
        isAuthenticated: true,
        user: global.createMockUser(overrides),
      },
    });
  const admin = () => asUser({ email: "test@example.com" });
  const stranger = () => asUser({ email: "stranger@example.com" });
  const forbidden = { extensions: { code: "FORBIDDEN" } };

  beforeEach(async () => {
    await Promise.all([Currency.deleteMany({}), Family.deleteMany({})]);
  });

  it("an admin from SYSTEM_ADMIN_EMAILS creates, updates and deletes currencies", async () => {
    const [created] = await createCurrencies(
      null,
      { currencies: [{ name: "Euro", code: "EUR", symbol: "€" }] },
      admin()
    );
    expect(await Currency.countDocuments()).toBe(1);

    await updateCurrencies(
      null,
      { updates: [{ id: String(created._id), symbol: "EUR!" }] },
      admin()
    );
    expect((await Currency.findById(created._id)).symbol).toBe("EUR!");

    await deleteCurrencies(null, { ids: [String(created._id)] }, admin());
    expect(await Currency.countDocuments()).toBe(0);
  });

  it("a non-admin gets FORBIDDEN from all three and nothing changes", async () => {
    const existing = await Currency.create({
      name: "Zloty",
      code: "PLN",
      symbol: "zł",
    });

    await expect(
      createCurrencies(
        null,
        { currencies: [{ name: "Euro", code: "EUR", symbol: "€" }] },
        stranger()
      )
    ).rejects.toMatchObject(forbidden);
    await expect(
      updateCurrencies(
        null,
        { updates: [{ id: String(existing._id), symbol: "X" }] },
        stranger()
      )
    ).rejects.toMatchObject(forbidden);
    await expect(
      deleteCurrencies(null, { ids: [String(existing._id)] }, stranger())
    ).rejects.toMatchObject(forbidden);

    expect(await Currency.countDocuments()).toBe(1);
    expect((await Currency.findById(existing._id)).symbol).toBe("zł");
  });

  it("an unverified user with an admin email is refused", async () => {
    await expect(
      createCurrencies(
        null,
        { currencies: [{ name: "Euro", code: "EUR", symbol: "€" }] },
        asUser({ email: "test@example.com", isEmailVerified: false })
      )
    ).rejects.toMatchObject(forbidden);
    expect(await Currency.countDocuments()).toBe(0);
  });

  it("refuses to delete a currency that a family uses and keeps it", async () => {
    const used = await Currency.create({
      name: "Zloty",
      code: "PLN",
      symbol: "zł",
    });
    const spare = await Currency.create({
      name: "Euro",
      code: "EUR",
      symbol: "€",
    });
    await Family.create({
      name: "Uses PLN",
      ownerId: new mongoose.Types.ObjectId(),
      currency: used._id,
    });

    await expect(
      deleteCurrencies(
        null,
        { ids: [String(used._id), String(spare._id)] },
        admin()
      )
    ).rejects.toMatchObject({ extensions: { code: "CURRENCY_IN_USE" } });

    expect(await Currency.countDocuments()).toBe(2);
  });
});
