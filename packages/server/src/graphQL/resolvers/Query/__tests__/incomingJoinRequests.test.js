const { GraphQLError } = require("graphql");
const incomingJoinRequests = require("../incomingJoinRequests");
const { FamilyJoinRequest } = require("../../../../database/schemas");
const ERROR_CODES = require("../../../../constants/errorCodes");

// Mock dependencies
jest.mock("../../../../database/schemas");

describe("incomingJoinRequests", () => {
  let mockContext;
  let mockOwner;
  let consoleErrorSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();

    mockOwner = {
      _id: "owner123",
      email: "owner@example.com",
      familyId: "family1",
      roleInFamily: "OWNER"
    };

    mockContext = {
      auth: {
        isAuthenticated: true,
        user: mockOwner
      }
    };

    // Simple working mocks
    FamilyJoinRequest.find = jest.fn().mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([
              {
                _id: "request1",
                userId: {
                  _id: "user1",
                  firstName: "Jane",
                  lastName: "Doe",
                  email: "jane@example.com"
                },
                familyId: {
                  _id: "family1",
                  name: "Test Family"
                }
              }
            ])
          })
        })
      })
    });
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  describe("authentication", () => {
    it("should require authentication", async () => {
      await expect(
        incomingJoinRequests(null, {}, {})
      ).rejects.toThrow("Authentication required");
    });

    it("should require authenticated user", async () => {
      await expect(
        incomingJoinRequests(null, {}, { auth: { isAuthenticated: false, user: mockOwner }})
      ).rejects.toThrow("Authentication required");
    });
  });

  describe("successful flow", () => {
    it("should return join requests successfully", async () => {
      const result = await incomingJoinRequests(null, {}, mockContext);

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(1);
      expect(result[0]._id).toBe("request1");
    });

    it("should query the pending requests of the user's own family", async () => {
      await incomingJoinRequests(null, {}, mockContext);

      expect(FamilyJoinRequest.find).toHaveBeenCalledWith({
        familyId: { $in: ["family1"] },
        status: "PENDING",
        isActive: true
      });
    });

    it.each(["MEMBER", "ADMIN", undefined])(
      "should return an empty array for role %s (owner-only)",
      async role => {
        mockContext.auth.user = { ...mockOwner, roleInFamily: role };

        const result = await incomingJoinRequests(null, {}, mockContext);

        expect(result).toEqual([]);
        expect(FamilyJoinRequest.find).not.toHaveBeenCalled();
      }
    );

    it("should return an empty array for a user without a family", async () => {
      mockContext.auth.user = { ...mockOwner, familyId: null };

      const result = await incomingJoinRequests(null, {}, mockContext);

      expect(result).toEqual([]);
      expect(FamilyJoinRequest.find).not.toHaveBeenCalled();
    });
  });

  describe("error handling", () => {
    it("should handle join request query errors", async () => {
      FamilyJoinRequest.find().populate().populate().sort().lean.mockRejectedValue(new Error("DB error"));

      await expect(
        incomingJoinRequests(null, {}, mockContext)
      ).rejects.toThrow("Failed to fetch incoming join requests");
    });
  });
});
