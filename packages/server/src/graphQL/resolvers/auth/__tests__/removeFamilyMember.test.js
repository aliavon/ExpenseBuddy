const { removeFamilyMemberResolver } = require("../removeFamilyMember");
const { User } = require("../../../../database/schemas");

jest.mock("../../../../database/schemas", () => ({
  User: {
    findById: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn(),
      }),
    }),
    findByIdAndUpdate: jest.fn(),
  },
}));

const ownerContext = (overrides = {}) => ({
  auth: {
    isAuthenticated: true,
    user: {
      _id: "owner-id",
      email: "owner@example.com",
      familyId: "family-id",
      roleInFamily: "OWNER",
      ...overrides,
    },
  },
});

const target = (overrides = {}) => ({
  _id: "member-id",
  familyId: "family-id",
  roleInFamily: "MEMBER",
  isActive: true,
  ...overrides,
});

const remove = (context, userId = "member-id") =>
  removeFamilyMemberResolver(null, { userId }, context);

describe("removeFamilyMember resolver", () => {
  let consoleErrorSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation();
  });

  afterEach(() => consoleErrorSpy.mockRestore());

  describe("successful member removal", () => {
    it("removes a member and resets familyId together with the role", async () => {
      User.findById().select().lean.mockResolvedValue(target());

      await expect(remove(ownerContext())).resolves.toBe(true);

      expect(User.findById).toHaveBeenCalledWith("member-id");
      expect(User.findByIdAndUpdate).toHaveBeenCalledWith("member-id", {
        familyId: null,
        roleInFamily: "MEMBER",
      });
    });

    it("lets the owner remove an admin", async () => {
      User.findById()
        .select()
        .lean.mockResolvedValue(target({ roleInFamily: "ADMIN" }));

      await expect(remove(ownerContext())).resolves.toBe(true);
      expect(User.findByIdAndUpdate).toHaveBeenCalled();
    });

    it("removes a deactivated user (isActive is not checked)", async () => {
      User.findById()
        .select()
        .lean.mockResolvedValue(target({ isActive: false }));

      await expect(remove(ownerContext())).resolves.toBe(true);
    });
  });

  describe("authentication and authorization", () => {
    it("requires authentication", async () => {
      await expect(remove({ auth: null })).rejects.toThrow(
        "Authentication required"
      );
      await expect(remove({ auth: { user: null } })).rejects.toThrow(
        "Authentication required"
      );
      expect(User.findById).not.toHaveBeenCalled();
    });

    it("requires the caller to be in a family", async () => {
      await expect(remove(ownerContext({ familyId: null }))).rejects.toThrow(
        "User is not part of any family"
      );
      expect(User.findById).not.toHaveBeenCalled();
    });

    it.each(["MEMBER", "ADMIN", undefined])(
      "refuses a caller whose role is %s (owner-only), before looking at the target",
      async (role) => {
        await expect(
          remove(ownerContext({ roleInFamily: role }))
        ).rejects.toThrow(
          "Unauthorized: Only family owners can remove members"
        );

        expect(User.findById).not.toHaveBeenCalled();
        expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
      }
    );
  });

  describe("business logic errors", () => {
    it("fails when the target user does not exist", async () => {
      User.findById().select().lean.mockResolvedValue(null);

      await expect(remove(ownerContext())).rejects.toThrow("User not found");
      expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it("fails when the target is in another family", async () => {
      User.findById()
        .select()
        .lean.mockResolvedValue(target({ familyId: "other-family-id" }));

      await expect(remove(ownerContext())).rejects.toThrow(
        "User is not a member of your family"
      );
      expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it("refuses to remove the family owner", async () => {
      User.findById()
        .select()
        .lean.mockResolvedValue(target({ roleInFamily: "OWNER" }));

      await expect(remove(ownerContext(), "other-owner")).rejects.toThrow(
        "Cannot remove family owner"
      );
      expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it("refuses to remove oneself (the caller is the owner)", async () => {
      User.findById()
        .select()
        .lean.mockResolvedValue(
          target({ _id: "owner-id", roleInFamily: "OWNER" })
        );

      await expect(remove(ownerContext(), "owner-id")).rejects.toThrow(
        "Cannot remove family owner"
      );
    });
  });

  describe("database errors", () => {
    it("wraps a failing user lookup", async () => {
      User.findById().select().lean.mockRejectedValue(new Error("db down"));

      await expect(remove(ownerContext())).rejects.toThrow(
        "Failed to remove family member"
      );
      expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it("wraps a failing update", async () => {
      User.findById().select().lean.mockResolvedValue(target());
      User.findByIdAndUpdate.mockRejectedValue(new Error("write failed"));

      await expect(remove(ownerContext())).rejects.toThrow(
        "Failed to remove family member"
      );
    });
  });
});
