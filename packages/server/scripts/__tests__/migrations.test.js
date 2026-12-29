const fs = require("fs");
const os = require("os");
const path = require("path");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const {
  User,
  Family,
  Currency,
  Purchase,
  FamilyIncome,
} = require("../../src/database/schemas");

jest.mock("../../src/auth/emailService", () => ({
  sendPasswordResetEmail: jest.fn(async () => true),
}));
const emailService = require("../../src/auth/emailService");
const { loginResolver } = require("../../src/graphQL/resolvers/auth/login");
const {
  requestPasswordResetResolver,
} = require("../../src/graphQL/resolvers/auth/requestPasswordReset");
const {
  resetPasswordResolver,
} = require("../../src/graphQL/resolvers/auth/resetPassword");

const SKIP = { skipTenantScope: true };
const BCRYPT_HASH = /\$2[aby]\$\d{2}\$/;
const checkpointDir = fs.mkdtempSync(
  path.join(os.tmpdir(), "fin8-checkpoints-")
);
process.env.MIGRATION_CHECKPOINT_DIR = checkpointDir;
const migration = require("../auth-migration");

describe("requiring a migration script", () => {
  it.each(["auth-migration", "migrate", "type-update"])(
    "%s does not connect to a database or change data",
    async (name) => {
      const connect = jest.spyOn(mongoose, "connect");
      const exit = jest.spyOn(process, "exit").mockImplementation(() => {});
      const countBefore = await User.countDocuments({});

      jest.isolateModules(() => {
        const mod = require(`../${name}`);
        expect(typeof mod.runMigration).toBe("function");
      });

      expect(connect).not.toHaveBeenCalled();
      expect(exit).not.toHaveBeenCalled();
      expect(await User.countDocuments({})).toBe(countBefore);
      connect.mockRestore();
      exit.mockRestore();
    }
  );

  it("the scripts read the database address from the server config", () => {
    for (const name of ["auth-migration", "migrate", "type-update"]) {
      const source = fs.readFileSync(
        path.join(__dirname, "..", `${name}.js`),
        "utf8"
      );
      expect(source).toMatch(
        /DATABASE_URL\s*}\s*=\s*require\("..\/src\/config"\)/
      );
      expect(source).not.toMatch(/mongodb:\/\/localhost/);
      expect(source).toMatch(/require\.main === module/);
    }
  });
});

describe("auth-migration", () => {
  const legacy = (name) => ({
    _id: new mongoose.Types.ObjectId(),
    firstName: name,
    lastName: "Legacy",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  let legacyUsers;
  let existing;

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Family.deleteMany({}),
      Currency.deleteMany({}),
      Purchase.deleteMany({}, SKIP),
      FamilyIncome.deleteMany({}, SKIP),
    ]);
    fs.rmSync(checkpointDir, { recursive: true, force: true });

    // a legacy database predates the unique email index, which would refuse two users
    // without an email
    await User.collection.dropIndex("email_1").catch(() => {});
    legacyUsers = [legacy("Ann"), legacy("Bob")];
    await User.collection.insertMany(legacyUsers);
    existing = await User.create({
      firstName: "Already",
      lastName: "Migrated",
      email: "already@example.com",
      password: "Str0ng!Passw0rd",
    });
  });

  const rawUser = (id) => User.collection.findOne({ _id: id });
  const migrate = async () => {
    const currency = await migration.createDefaultCurrency();
    const family = await migration.createLegacyFamily(currency._id);
    return migration.migrateUsers(family._id);
  };
  const checkpointText = () =>
    fs
      .readdirSync(checkpointDir)
      .map((f) => fs.readFileSync(path.join(checkpointDir, f), "utf8"))
      .join("\n");

  it("gives each user a different random password and sets mustResetPassword", async () => {
    await migrate();

    const [ann, bob] = await Promise.all(
      legacyUsers.map((u) => rawUser(u._id))
    );
    expect(ann.password).toMatch(BCRYPT_HASH);
    expect(bob.password).toMatch(BCRYPT_HASH);
    expect(ann.password).not.toBe(bob.password);
    expect(ann.mustResetPassword).toBe(true);
    expect(bob.mustResetPassword).toBe(true);
  });

  it("does not use the old shared password", async () => {
    await migrate();

    for (const { _id } of legacyUsers) {
      const user = await User.findById(_id).select("+password");
      expect(await bcrypt.compare("temp123", user.password)).toBe(false);
    }
    expect(
      fs.readFileSync(path.join(__dirname, "..", "auth-migration.js"), "utf8")
    ).not.toContain("temp123");
  });

  it("writes a checkpoint without any password hash or token", async () => {
    await migration.createCheckpoint();

    const text = checkpointText();
    expect(text).toContain("already@example.com");
    expect(text).not.toMatch(BCRYPT_HASH);
    const [file] = fs.readdirSync(checkpointDir);
    const saved = JSON.parse(
      fs.readFileSync(path.join(checkpointDir, file), "utf8")
    );
    for (const user of saved.collections.users) {
      expect(user).not.toHaveProperty("password");
      expect(user).not.toHaveProperty("passwordResetToken");
      expect(user).not.toHaveProperty("emailVerificationToken");
    }
    // which secrets a user had is recorded by name only
    expect(Object.values(saved.secretsPresent)).toContainEqual(["password"]);
  });

  it("a checkpoint taken after the migration holds no hash either", async () => {
    await migrate();
    await migration.createCheckpoint();

    expect(checkpointText()).not.toMatch(BCRYPT_HASH);
  });

  it("keeps the checkpoint readable by its owner only", async () => {
    await migration.createCheckpoint();

    const [file] = fs.readdirSync(checkpointDir);
    if (process.platform !== "win32") {
      expect(fs.statSync(path.join(checkpointDir, file)).mode & 0o077).toBe(0);
    }
  });

  it("a rollback undoes the migration and keeps every stored password as it was", async () => {
    const hashBefore = (await User.findById(existing._id).select("+password"))
      .password;
    const checkpoint = await migration.createCheckpoint();
    await migrate();

    const result = await migration.rollbackMigration(checkpoint);

    expect(result.success).toBe(true);
    for (const { _id } of legacyUsers) {
      const user = await rawUser(_id);
      expect(user.email).toBeUndefined();
      expect(user.password).toBeUndefined();
      expect(user.mustResetPassword).toBeUndefined();
      expect(user.familyId).toBeUndefined();
    }
    const kept = await User.findById(existing._id).select("+password");
    expect(kept.password).toBe(hashBefore);
    expect(await bcrypt.compare("Str0ng!Passw0rd", kept.password)).toBe(true);
  });

  it("a rollback restores purchases and incomes that have no family", async () => {
    await Purchase.collection.insertOne({
      itemId: new mongoose.Types.ObjectId(),
      quantity: 1,
      unit: "kg",
      price: 1,
      date: new Date(),
    });
    const checkpoint = await migration.createCheckpoint();

    await migration.rollbackMigration(checkpoint);

    const rows = await Purchase.collection.find({}).toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0].familyId).toBeUndefined();
  });
});

describe("login of a user who must reset the password", () => {
  const PASSWORD = "Str0ng!Passw0rd";
  const NEW_PASSWORD = "An0ther!Passw0rd";
  let user;

  beforeEach(async () => {
    jest.clearAllMocks();
    await User.deleteMany({});
    user = await User.create({
      firstName: "Must",
      lastName: "Reset",
      email: "must@example.com",
      password: PASSWORD,
      mustResetPassword: true,
    });
  });

  const login = (password) =>
    loginResolver(null, { input: { email: "must@example.com", password } });

  it("cannot log in, even with the right password", async () => {
    await expect(login(PASSWORD)).rejects.toMatchObject({
      extensions: { code: "PASSWORD_RESET_REQUIRED" },
    });
  });

  it("a wrong password is still just invalid credentials", async () => {
    await expect(login("wrong")).rejects.toMatchObject({
      extensions: { code: "INVALID_CREDENTIALS" },
    });
  });

  it("can log in after resetting the password", async () => {
    await requestPasswordResetResolver(null, { email: "must@example.com" });
    const calls = emailService.sendPasswordResetEmail.mock.calls;
    const link = calls[calls.length - 1][1];

    await resetPasswordResolver(null, {
      input: { token: link, newPassword: NEW_PASSWORD },
    });

    expect((await User.findById(user._id)).mustResetPassword).toBe(false);
    const session = await login(NEW_PASSWORD);
    expect(session.accessToken).toBeTruthy();
  });
});

describe("revoke-legacy-passwords", () => {
  const {
    revokeLegacyPasswords,
    LEGACY_PASSWORD,
  } = require("../revoke-legacy-passwords");
  const silent = { log: () => {} };
  let stale;
  let changed;

  beforeEach(async () => {
    await User.deleteMany({});
    // the old migration stored the hash directly: the plaintext is shorter than the
    // schema's minimum length
    const staleId = new mongoose.Types.ObjectId();
    await User.collection.insertOne({
      _id: staleId,
      firstName: "S",
      lastName: "T",
      email: "stale@example.com",
      password: await bcrypt.hash(LEGACY_PASSWORD, 4),
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    stale = { _id: staleId };
    changed = await User.create({
      firstName: "C",
      lastName: "H",
      email: "changed@example.com",
      password: "Str0ng!Passw0rd",
    });
  });

  it("lists accounts on the legacy password and changes nothing in a dry run", async () => {
    const before = (await User.findById(stale._id).select("+password"))
      .password;

    const { revoked } = await revokeLegacyPasswords({
      apply: false,
      ...silent,
    });

    expect(revoked.map((r) => r.email)).toEqual(["stale@example.com"]);
    const after = await User.findById(stale._id).select("+password");
    expect(after.password).toBe(before);
    expect(after.mustResetPassword).toBe(false);
  });

  it("locks them, ends their sessions and leaves other accounts alone", async () => {
    await revokeLegacyPasswords({ apply: true, ...silent });

    const locked = await User.findById(stale._id).select("+password");
    expect(await bcrypt.compare(LEGACY_PASSWORD, locked.password)).toBe(false);
    expect(locked.mustResetPassword).toBe(true);
    expect(locked.tokenVersion).toBe(1);

    const untouched = await User.findById(changed._id).select("+password");
    expect(await bcrypt.compare("Str0ng!Passw0rd", untouched.password)).toBe(
      true
    );
    expect(untouched.mustResetPassword).toBe(false);
  });

  it("finds nothing the second time", async () => {
    await revokeLegacyPasswords({ apply: true, ...silent });

    const second = await revokeLegacyPasswords({ apply: true, ...silent });

    expect(second.revoked).toEqual([]);
  });
});

describe("backfill-email-verified", () => {
  const { backfillEmailVerified } = require("../backfill-email-verified");
  const silent = { log: () => {} };

  const mk = (email, extra = {}) =>
    User.create({
      firstName: "B",
      lastName: "V",
      email,
      password: "Str0ng!Passw0rd",
      ...extra,
    });
  const verified = async (email) =>
    (await User.findOne({ email })).isEmailVerified;

  beforeEach(async () => {
    await User.deleteMany({});
    await mk("old@example.com");
    await mk("done@example.com", { isEmailVerified: true });
    await mk("locked@example.com", { mustResetPassword: true });
  });

  it("only reports in a dry run", async () => {
    const { count } = await backfillEmailVerified({ apply: false, ...silent });

    expect(count).toBe(1);
    expect(await verified("old@example.com")).toBe(false);
  });

  it("verifies unverified users, leaves users who must reset their password, and is idempotent", async () => {
    await backfillEmailVerified({ apply: true, ...silent });

    expect(await verified("old@example.com")).toBe(true);
    expect(await verified("locked@example.com")).toBe(false);
    expect(
      (await backfillEmailVerified({ apply: true, ...silent })).count
    ).toBe(0);
  });
});
