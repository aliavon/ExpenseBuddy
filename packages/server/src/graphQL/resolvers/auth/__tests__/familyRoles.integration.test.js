const mongoose = require("mongoose");
const { User, Family, Currency } = require("../../../../database/schemas");
const { enhanceContextWithAuth } = require("../../../../auth/authContext");
const { generateAccessToken } = require("../../../../auth/jwtUtils");
const { createFamilyResolver } = require("../createFamily");
const { joinFamilyByCodeResolver } = require("../joinFamilyByCode");
const { leaveFamilyResolver } = require("../leaveFamily");
const { requestJoinFamilyResolver } = require("../requestJoinFamily");
const { respondToJoinRequestResolver } = require("../respondToJoinRequest");
const { updateFamilyResolver } = require("../updateFamily");
const { removeFamilyMemberResolver } = require("../removeFamilyMember");
const { familyMembersResolver } = require("../../Query/familyMembers");
const incomingJoinRequests = require("../../Query/incomingJoinRequests");
const {
  backfillFamilyRoles,
} = require("../../../../../scripts/backfill-family-roles");

jest.mock("../../../../auth/redisClient", () => ({
  isTokenBlacklisted: jest.fn(async () => false),
  blacklistToken: jest.fn(async () => true),
}));
jest.mock("../../../../auth/emailService", () => ({
  sendFamilyJoinRequestEmail: jest.fn(async () => true),
  sendFamilyJoinResponseEmail: jest.fn(async () => true),
}));

const mkUser = (name) =>
  User.create({
    firstName: name,
    lastName: "Test",
    email: `${name}.${new mongoose.Types.ObjectId()}@example.com`,
    password: "Str0ng!Passw0rd",
    isActive: true,
  });

// The context the server builds for a request carrying this user's token
const ctxOf = async (user) => {
  const token = generateAccessToken({ userId: String(user._id) });
  const request = {
    headers: {
      get: (n) =>
        n.toLowerCase() === "authorization" ? `Bearer ${token}` : null,
    },
  };
  return enhanceContextWithAuth({ request }, {});
};

describe("family roles follow every membership change", () => {
  let currency;
  let owner;
  let member;

  beforeEach(async () => {
    jest.clearAllMocks();
    await Promise.all([
      User.deleteMany({}),
      Family.deleteMany({}),
      Currency.deleteMany({}),
    ]);
    currency = await Currency.create({
      name: "Zloty",
      code: "PLN",
      symbol: "zł",
      isActive: true,
    });
    owner = await mkUser("owner");
    member = await mkUser("member");
  });

  const create = async () =>
    createFamilyResolver(
      null,
      { input: { name: "Tests", currencyId: String(currency._id) } },
      await ctxOf(owner)
    );

  it("a family creator is OWNER and may update the family and see its members", async () => {
    const family = await create();

    expect((await User.findById(owner._id)).roleInFamily).toBe("OWNER");
    const ctx = await ctxOf(owner);
    expect(ctx.auth.permissions.canManageMembers).toBe(true);
    expect(ctx.auth.permissions.canEditFamily).toBe(true);

    await expect(
      updateFamilyResolver(
        null,
        { input: { familyId: String(family._id), name: "Renamed" } },
        ctx
      )
    ).resolves.toMatchObject({ name: "Renamed" });
    await expect(familyMembersResolver(null, {}, ctx)).resolves.toHaveLength(1);
  });

  it("joining by code and by approval gives MEMBER, who is refused owner-only operations", async () => {
    const family = await create();
    const code = (await Family.findById(family._id)).inviteCode;

    await joinFamilyByCodeResolver(
      null,
      { inviteCode: code },
      await ctxOf(member)
    );
    expect((await User.findById(member._id)).roleInFamily).toBe("MEMBER");

    const memberCtx = await ctxOf(member);
    await expect(
      updateFamilyResolver(
        null,
        { input: { familyId: String(family._id), name: "Hijack" } },
        memberCtx
      )
    ).rejects.toThrow(/Only family owner/);
    await expect(
      removeFamilyMemberResolver(null, { userId: String(owner._id) }, memberCtx)
    ).rejects.toThrow(/Only family owners/);
    await expect(familyMembersResolver(null, {}, memberCtx)).rejects.toThrow(
      /Only family owners/
    );
    await expect(incomingJoinRequests(null, {}, memberCtx)).resolves.toEqual(
      []
    );
  });

  it("approval of a join request makes the requester a MEMBER and the owner can remove them", async () => {
    const family = await create();
    await requestJoinFamilyResolver(
      null,
      { familyId: String(family._id) },
      await ctxOf(member)
    );

    const ownerCtx = await ctxOf(owner);
    const pending = await incomingJoinRequests(null, {}, ownerCtx);
    expect(pending).toHaveLength(1);

    await respondToJoinRequestResolver(
      null,
      { input: { requestId: String(pending[0]._id), response: "APPROVE" } },
      ownerCtx
    );
    expect(await User.findById(member._id)).toMatchObject({
      roleInFamily: "MEMBER",
      familyId: family._id,
    });

    await expect(
      removeFamilyMemberResolver(null, { userId: String(member._id) }, ownerCtx)
    ).resolves.toBe(true);
    expect(await User.findById(member._id)).toMatchObject({
      familyId: null,
      roleInFamily: "MEMBER",
    });
  });

  it("leaving and rejoining does not end with all-false permissions", async () => {
    const family = await create();
    const code = (await Family.findById(family._id)).inviteCode;
    await joinFamilyByCodeResolver(
      null,
      { inviteCode: code },
      await ctxOf(member)
    );

    await leaveFamilyResolver(null, {}, await ctxOf(member));
    await joinFamilyByCodeResolver(
      null,
      { inviteCode: code },
      await ctxOf(member)
    );

    const ctx = await ctxOf(member);
    expect(ctx.auth.permissions.canViewFamily).toBe(true);
  });

  it("the owner cannot be turned into an owner-less family by a stale ownerId alone", async () => {
    // legacy data: ownerId set, creator still MEMBER
    const family = await create();
    await User.updateOne({ _id: owner._id }, { roleInFamily: "MEMBER" });

    await expect(
      updateFamilyResolver(
        null,
        { input: { familyId: String(family._id), name: "Nope" } },
        await ctxOf(owner)
      )
    ).rejects.toThrow(/Only family owner/);
  });
});

describe("backfillFamilyRoles", () => {
  let family;
  let ownerUser;
  let adminUser;
  let roleless;

  beforeEach(async () => {
    await Promise.all([User.deleteMany({}), Family.deleteMany({})]);
    const currencyId = new mongoose.Types.ObjectId();
    ownerUser = await mkUser("legacyowner");
    adminUser = await mkUser("legacyadmin");
    roleless = await mkUser("roleless");
    family = await Family.create({
      name: "Legacy",
      ownerId: ownerUser._id,
      currency: currencyId,
      isActive: true,
    });
    await User.updateOne(
      { _id: ownerUser._id },
      { familyId: family._id, roleInFamily: "MEMBER" }
    );
    await User.updateOne(
      { _id: adminUser._id },
      { familyId: family._id, roleInFamily: "ADMIN" }
    );
    // a member whose role was $unset by the old removeFamilyMember
    await User.collection.updateOne(
      { _id: roleless._id },
      { $set: { familyId: family._id }, $unset: { roleInFamily: "" } }
    );
  });

  const roles = async () =>
    Object.fromEntries(
      (await User.find({}).lean()).map((u) => [u.firstName, u.roleInFamily])
    );
  const silent = { log: () => {} };

  it("changes nothing in a dry run but reports what it would do", async () => {
    const before = await roles();

    const report = await backfillFamilyRoles({ apply: false, ...silent });

    expect(report).toMatchObject({ owners: 1, members: 1 });
    expect(await roles()).toEqual(before);
  });

  it("sets OWNER for the family owner and MEMBER for role-less members, keeps ADMIN", async () => {
    await backfillFamilyRoles({ apply: true, ...silent });

    expect(await roles()).toMatchObject({
      legacyowner: "OWNER",
      legacyadmin: "ADMIN",
      roleless: "MEMBER",
    });
  });

  it("changes rows only the first time it is applied", async () => {
    await backfillFamilyRoles({ apply: true, ...silent });
    const second = await backfillFamilyRoles({ apply: true, ...silent });

    expect(second).toMatchObject({ owners: 0, members: 0 });
  });

  it("lists a family whose ownerId is not a member instead of guessing", async () => {
    await User.updateOne({ _id: ownerUser._id }, { familyId: null });

    const report = await backfillFamilyRoles({ apply: true, ...silent });

    expect(report.ownersNotMembers).toEqual([String(family._id)]);
    expect((await roles()).legacyowner).toBe("MEMBER");
  });
});
