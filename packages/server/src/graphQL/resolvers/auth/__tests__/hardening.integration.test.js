const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { User, Family, Currency } = require("../../../../database/schemas");
const { generateInvitationToken } = require("../../../../auth/jwtUtils");
const { registerResolver } = require("../register");
const { loginResolver } = require("../login");
const searchFamilies = require("../../Query/searchFamilies");
const getUsers = require("../../Query/getUsers");

jest.mock("../../../../auth/emailService", () => ({
  sendVerificationEmail: jest.fn(async () => true),
}));
const emailService = require("../../../../auth/emailService");

const PASSWORD = "Str0ng!Passw0rd";
const registerInput = (overrides = {}) => ({
  input: {
    firstName: "Ann",
    lastName: "Lee",
    email: "ann@example.com",
    password: PASSWORD,
    ...overrides,
  },
});

describe("search input is matched literally and bounded", () => {
  let owner;
  let familyId;

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Family.deleteMany({}),
      Currency.deleteMany({}),
    ]);
    const currency = await Currency.create({
      name: "Zloty",
      code: "PLN",
      symbol: "zł",
    });
    owner = await User.create({
      firstName: "Owner",
      lastName: "One",
      email: "owner@example.com",
      password: PASSWORD,
    });
    await Family.create([
      { name: "a.b Family", ownerId: owner._id, currency: currency._id },
      { name: "aXb Family", ownerId: owner._id, currency: currency._id },
      { name: "(a+)+$ Family", ownerId: owner._id, currency: currency._id },
    ]);
    const family = await Family.findOne({ name: "a.b Family" });
    familyId = String(family._id);
    await User.updateOne({ _id: owner._id }, { familyId: family._id });
    await User.create([
      {
        firstName: "J.n",
        lastName: "Doe",
        email: "dot@example.com",
        password: PASSWORD,
        familyId: family._id,
      },
      {
        firstName: "Jon",
        lastName: "Doe",
        email: "jon@example.com",
        password: PASSWORD,
        familyId: family._id,
      },
    ]);
  });

  const ctx = () =>
    global.createMockContext({
      auth: {
        isAuthenticated: true,
        user: global.createMockUser({ familyId, id: String(owner._id) }),
        family: { _id: familyId, id: familyId },
      },
    });

  it("searchFamilies treats '.' as a literal dot", async () => {
    const found = await searchFamilies(null, { searchTerm: "a.b" }, ctx());
    expect(found.map((f) => f.name)).toEqual(["a.b Family"]);
  });

  it("searchFamilies matches regex syntax literally, not as a pattern", async () => {
    const found = await searchFamilies(null, { searchTerm: "(a+)+$" }, ctx());
    expect(found.map((f) => f.name)).toEqual(["(a+)+$ Family"]);
    await expect(
      searchFamilies(null, { searchTerm: ".*" }, ctx())
    ).resolves.toEqual([]);
  });

  it("searchFamilies rejects a term over the cap", async () => {
    await expect(
      searchFamilies(null, { searchTerm: "a".repeat(101) }, ctx())
    ).rejects.toMatchObject({ extensions: { code: "VALIDATION_ERROR" } });
  });

  it("getUsers treats '.' literally and '.*' matches nothing", async () => {
    const dot = await getUsers(null, { search: "J.n" }, ctx());
    expect(dot.map((u) => u.firstName)).toEqual(["J.n"]);
    await expect(getUsers(null, { search: ".*" }, ctx())).resolves.toEqual([]);
  });

  it("getUsers rejects a term over the cap", async () => {
    await expect(
      getUsers(null, { search: "a".repeat(101) }, ctx())
    ).rejects.toMatchObject({ extensions: { code: "VALIDATION_ERROR" } });
  });
});

describe("register", () => {
  let family;

  beforeEach(async () => {
    jest.clearAllMocks();
    await Promise.all([
      User.deleteMany({}),
      Family.deleteMany({}),
      Currency.deleteMany({}),
    ]);
    const currency = await Currency.create({
      name: "Dollar",
      code: "USD",
      symbol: "$",
    });
    family = await Family.create({
      name: "Existing",
      ownerId: new mongoose.Types.ObjectId(),
      currency: currency._id,
    });
  });

  it("a registered user can log in with the password they chose", async () => {
    await registerResolver(null, registerInput());
    await User.updateOne(
      { email: "ann@example.com" },
      { isActive: true, isEmailVerified: true }
    );

    const session = await loginResolver(null, {
      input: { email: "ann@example.com", password: PASSWORD },
    });

    expect(session.accessToken).toBeTruthy();
  });

  it("answers an already used email exactly like a new one", async () => {
    const fresh = await registerResolver(null, registerInput());
    const again = await registerResolver(null, registerInput());

    expect(again).toEqual(fresh);
    expect(await User.countDocuments({ email: "ann@example.com" })).toBe(1);
  });

  it("sends no verification email for an already registered address", async () => {
    await registerResolver(null, registerInput());
    emailService.sendVerificationEmail.mockClear();

    await registerResolver(null, registerInput());

    expect(emailService.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it("does not replace the password of an existing account", async () => {
    await registerResolver(null, registerInput());
    const before = (await User.findOne({}).select("+password")).password;

    await registerResolver(
      null,
      registerInput({ password: "Other!Passw0rd1" })
    );

    expect((await User.findOne({}).select("+password")).password).toBe(before);
  });

  it("rejects an invalid invitationToken and creates neither user nor family", async () => {
    const familiesBefore = await Family.countDocuments();

    await expect(
      registerResolver(null, registerInput({ invitationToken: "not-a-token" }))
    ).rejects.toMatchObject({ extensions: { code: "INVALID_INVITATION" } });

    expect(await User.countDocuments()).toBe(0);
    expect(await Family.countDocuments()).toBe(familiesBefore);
  });

  it("rejects an invalid invitationToken even when the email is already registered", async () => {
    await registerResolver(null, registerInput());

    await expect(
      registerResolver(null, registerInput({ invitationToken: "not-a-token" }))
    ).rejects.toMatchObject({ extensions: { code: "INVALID_INVITATION" } });
  });

  it("rejects a valid token issued for another email", async () => {
    const token = generateInvitationToken({
      inviteeEmail: "someone.else@example.com",
      familyId: family._id,
      familyName: family.name,
      role: "MEMBER",
      invitedBy: new mongoose.Types.ObjectId(),
    });

    await expect(
      registerResolver(null, registerInput({ invitationToken: token }))
    ).rejects.toMatchObject({ extensions: { code: "INVALID_INVITATION" } });
    expect(await User.countDocuments()).toBe(0);
  });

  it("a valid invitationToken joins the invited family and creates no new one", async () => {
    const token = generateInvitationToken({
      inviteeEmail: "ann@example.com",
      familyId: family._id,
      familyName: family.name,
      role: "ADMIN",
      invitedBy: new mongoose.Types.ObjectId(),
    });

    await registerResolver(null, registerInput({ invitationToken: token }));

    expect(await Family.countDocuments()).toBe(1);
    expect(await User.findOne({ email: "ann@example.com" })).toMatchObject({
      familyId: family._id,
      roleInFamily: "ADMIN",
    });
  });
});

describe("password hashing on updates", () => {
  let user;
  const stored = async () =>
    (await User.findById(user._id).select("+password")).password;

  beforeEach(async () => {
    await User.deleteMany({});
    user = await User.create({
      firstName: "Pat",
      lastName: "Kim",
      email: "pat@example.com",
      password: PASSWORD,
    });
  });

  it.each([
    [
      "findOneAndUpdate",
      (id, p) => User.findOneAndUpdate({ _id: id }, { password: p }),
    ],
    [
      "findByIdAndUpdate with $set",
      (id, p) => User.findByIdAndUpdate(id, { $set: { password: p } }),
    ],
    ["updateOne", (id, p) => User.updateOne({ _id: id }, { password: p })],
    [
      "updateMany",
      (id, p) => User.updateMany({ _id: id }, { $set: { password: p } }),
    ],
  ])("%s never stores a plaintext password", async (_name, run) => {
    await run(user._id, "Plain!Text1234");

    const value = await stored();
    expect(value).not.toBe("Plain!Text1234");
    expect(await bcrypt.compare("Plain!Text1234", value)).toBe(true);
  });

  it("keeps a value that is already a bcrypt hash as it is", async () => {
    const hash = await bcrypt.hash("Prehashed!1234", 4);

    await User.updateOne({ _id: user._id }, { password: hash });

    expect(await stored()).toBe(hash);
  });

  it("does not touch the password when an update does not mention it", async () => {
    const before = await stored();

    await User.updateOne({ _id: user._id }, { firstName: "Patricia" });

    expect(await stored()).toBe(before);
  });

  it("saving a new user stores one bcrypt hash of the password", async () => {
    expect(await bcrypt.compare(PASSWORD, await stored())).toBe(true);
  });
});

describe("login token payload", () => {
  it("embeds the family id as a plain string, never the populated document", async () => {
    await Promise.all([User.deleteMany({}), Family.deleteMany({})]);
    const family = await Family.create({
      name: "Tokens",
      ownerId: new mongoose.Types.ObjectId(),
      currency: new mongoose.Types.ObjectId(),
      inviteCode: "ABCDEF0123456789",
    });
    await User.create({
      firstName: "Tom",
      lastName: "Ray",
      email: "tom@example.com",
      password: PASSWORD,
      isEmailVerified: true,
      familyId: family._id,
    });
    await User.create({
      firstName: "Zed",
      lastName: "Ray",
      email: "zed@example.com",
      password: PASSWORD,
      isEmailVerified: true,
    });

    const withFamily = await loginResolver(null, {
      input: { email: "tom@example.com", password: PASSWORD },
    });
    const withoutFamily = await loginResolver(null, {
      input: { email: "zed@example.com", password: PASSWORD },
    });

    const decoded = jwt.decode(withFamily.accessToken);
    expect(decoded.familyId).toBe(String(family._id));
    expect(JSON.stringify(decoded)).not.toContain("ABCDEF0123456789");
    expect(jwt.decode(withoutFamily.accessToken).familyId).toBeNull();
  });
});
