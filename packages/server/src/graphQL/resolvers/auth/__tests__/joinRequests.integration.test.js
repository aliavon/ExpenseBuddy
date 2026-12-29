const mongoose = require("mongoose");

const {
  User,
  Family,
  FamilyJoinRequest,
} = require("../../../../database/schemas");
const emailService = require("../../../../auth/emailService");
const {
  requestJoinFamilyResolver: requestJoinFamily,
} = require("../requestJoinFamily");
const {
  respondToJoinRequestResolver: respondToJoinRequest,
} = require("../respondToJoinRequest");
const ERROR_CODES = require("../../../../constants/errorCodes");

jest.mock("../../../../auth/emailService", () => ({
  sendFamilyJoinRequestEmail: jest.fn(async () => {}),
  sendFamilyJoinResponseEmail: jest.fn(async () => {}),
}));

const newId = () => new mongoose.Types.ObjectId();

async function makeFamily(name) {
  const owner = await User.create({
    firstName: name,
    lastName: "Owner",
    email: `${name.toLowerCase()}-owner@example.com`,
    password: "password12",
    roleInFamily: "OWNER",
  });
  const family = await Family.create({
    name,
    ownerId: owner._id,
    currency: newId(),
  });
  await User.updateOne({ _id: owner._id }, { familyId: family._id });
  return { owner: await User.findById(owner._id), family };
}

const ctxFor = (user) => ({
  auth: { isAuthenticated: true, user: user.toObject() },
});

describe("join requests", () => {
  let alpha;
  let beta;
  let applicant;

  beforeEach(async () => {
    jest.clearAllMocks();
    // the unique index on pending requests is what stops two simultaneous inserts
    await FamilyJoinRequest.init();
    alpha = await makeFamily("Alpha");
    beta = await makeFamily("Beta");
    applicant = await User.create({
      firstName: "Ann",
      lastName: "Applicant",
      email: "ann@example.com",
      password: "password12",
    });
  });

  async function pendingRequest(family, owner) {
    return FamilyJoinRequest.create({
      userId: applicant._id,
      familyId: family._id,
      ownerId: owner._id,
    });
  }

  describe("respondToJoinRequest", () => {
    it("two concurrent approvals change the membership once", async () => {
      const request = await pendingRequest(alpha.family, alpha.owner);
      const input = { requestId: request._id.toString(), response: "APPROVE" };

      const results = await Promise.allSettled([
        respondToJoinRequest(null, { input }, ctxFor(alpha.owner)),
        respondToJoinRequest(null, { input }, ctxFor(alpha.owner)),
      ]);

      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const failed = results.find((r) => r.status === "rejected");
      expect(failed.reason.extensions.code).toBe(
        ERROR_CODES.REQUEST_ALREADY_PROCESSED
      );
      const user = await User.findById(applicant._id);
      expect(String(user.familyId)).toBe(String(alpha.family._id));
      expect(emailService.sendFamilyJoinResponseEmail).toHaveBeenCalledTimes(1);
    });

    it("does not move a user who joined another family meanwhile", async () => {
      const request = await pendingRequest(alpha.family, alpha.owner);
      await User.updateOne(
        { _id: applicant._id },
        { familyId: beta.family._id, roleInFamily: "MEMBER" }
      );

      await expect(
        respondToJoinRequest(
          null,
          {
            input: { requestId: request._id.toString(), response: "APPROVE" },
          },
          ctxFor(alpha.owner)
        )
      ).rejects.toMatchObject({
        extensions: { code: ERROR_CODES.USER_ALREADY_IN_FAMILY },
      });

      const user = await User.findById(applicant._id);
      expect(String(user.familyId)).toBe(String(beta.family._id));
      const after = await FamilyJoinRequest.findById(request._id);
      expect(after.status).toBe("CANCELLED");
      expect(emailService.sendFamilyJoinResponseEmail).not.toHaveBeenCalled();
    });

    it("rejecting leaves the user without a family", async () => {
      const request = await pendingRequest(alpha.family, alpha.owner);

      await respondToJoinRequest(
        null,
        { input: { requestId: request._id.toString(), response: "REJECT" } },
        ctxFor(alpha.owner)
      );

      const user = await User.findById(applicant._id);
      expect(user.familyId).toBeFalsy();
      expect((await FamilyJoinRequest.findById(request._id)).status).toBe(
        "REJECTED"
      );
    });
  });

  describe("requestJoinFamily", () => {
    it("sends the owner one email and none for a duplicate pending request", async () => {
      const ctx = ctxFor(applicant);
      const args = { familyId: alpha.family._id.toString() };

      await expect(requestJoinFamily(null, args, ctx)).resolves.toBe(true);
      await expect(requestJoinFamily(null, args, ctx)).rejects.toMatchObject({
        extensions: { code: ERROR_CODES.DUPLICATE_FAMILY_REQUEST },
      });

      expect(emailService.sendFamilyJoinRequestEmail).toHaveBeenCalledTimes(1);
      expect(
        await FamilyJoinRequest.countDocuments({
          userId: applicant._id,
          status: "PENDING",
        })
      ).toBe(1);
    });

    it("two simultaneous requests create one and send one email", async () => {
      const ctx = ctxFor(applicant);
      const args = { familyId: alpha.family._id.toString() };

      const results = await Promise.allSettled([
        requestJoinFamily(null, args, ctx),
        requestJoinFamily(null, args, ctx),
      ]);

      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(emailService.sendFamilyJoinRequestEmail).toHaveBeenCalledTimes(1);
      expect(
        await FamilyJoinRequest.countDocuments({ userId: applicant._id })
      ).toBe(1);
    });
  });
});
