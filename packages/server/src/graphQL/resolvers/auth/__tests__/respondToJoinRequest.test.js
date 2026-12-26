const { GraphQLError } = require("graphql");
const respondToJoinRequest = require("../respondToJoinRequest");
const { FamilyJoinRequest, User } = require("../../../../database/schemas");
const { sendFamilyJoinResponseEmail } = require("../../../../auth/emailService");
const ERROR_CODES = require("../../../../constants/errorCodes");

// Mock dependencies
jest.mock("../../../../database/schemas");
jest.mock("../../../../auth/emailService");
// the transaction body runs against the mocked models
jest.mock("../../../../database/withTransaction", () =>
  jest.fn(async (fn) => fn({ fake: "session" }))
);

describe("respondToJoinRequest", () => {
  let mockContext;
  let mockArgs;
  let mockJoinRequest;
  let finalRequest;
  let consoleErrorSpy;
  let consoleLogSpy;
  let consoleWarnSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

    mockJoinRequest = {
      _id: "request123",
      isActive: true,
      status: "PENDING",
      userId: {
        _id: "user123",
        firstName: "Jane",
        lastName: "Doe",
        email: "jane@example.com"
      },
      familyId: {
        _id: "family123",
        name: "Test Family"
      }
    };

    mockContext = {
      auth: {
        isAuthenticated: true,
        user: {
          _id: "owner123",
          email: "owner@example.com",
          familyId: "family123",
          roleInFamily: "OWNER"
        }
      }
    };

    mockArgs = {
      input: {
        requestId: "request123",
        response: "APPROVE",
        message: "Welcome!"
      }
    };

    // Working mocks: findById reads the request; the claimed document is populated after the
    // update
    finalRequest = { ...mockJoinRequest, status: "APPROVED" };
    FamilyJoinRequest.findById = jest.fn().mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue(mockJoinRequest)
      })
    });

    FamilyJoinRequest.findOneAndUpdate = jest.fn().mockResolvedValue({
      populate: jest.fn().mockImplementation(async () => finalRequest)
    });
    FamilyJoinRequest.updateOne = jest.fn().mockResolvedValue({});
    User.updateOne = jest.fn().mockResolvedValue({ matchedCount: 1 });
    User.findById = jest.fn().mockReturnValue({
      select: jest.fn().mockResolvedValue({
        firstName: "John",
        lastName: "Owner"
      })
    });
    
    sendFamilyJoinResponseEmail.mockResolvedValue(true);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    consoleLogSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  describe("authentication", () => {
    it("should require authentication", async () => {
      await expect(
        respondToJoinRequest(null, mockArgs, {})
      ).rejects.toThrow("Authentication required");
    });

    it("should require authenticated user", async () => {
      await expect(
        respondToJoinRequest(null, mockArgs, { auth: { isAuthenticated: false }})
      ).rejects.toThrow("Authentication required");
    });
  });

  describe("successful approval", () => {
    it("should approve join request", async () => {
      const result = await respondToJoinRequest(null, mockArgs, mockContext);

      expect(result.status).toBe("APPROVED");
      expect(FamilyJoinRequest.findById).toHaveBeenCalledWith("request123");
    });

    it("should add user to family when approved", async () => {
      await respondToJoinRequest(null, mockArgs, mockContext);

      expect(FamilyJoinRequest.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: "request123", status: "PENDING", isActive: true },
        expect.objectContaining({ status: "APPROVED" }),
        expect.objectContaining({ new: true })
      );
      expect(User.updateOne).toHaveBeenCalledWith(
        { _id: "user123", familyId: null },
        { familyId: "family123", roleInFamily: "MEMBER" },
        expect.any(Object)
      );
    });

    it("should send email notification", async () => {
      await respondToJoinRequest(null, mockArgs, mockContext);

      expect(sendFamilyJoinResponseEmail).toHaveBeenCalled();
    });
  });

  describe("successful rejection", () => {
    beforeEach(() => {
      mockArgs.input.response = "REJECT";
      finalRequest = { ...mockJoinRequest, status: "REJECTED" };
    });

    it("should reject join request", async () => {
      const result = await respondToJoinRequest(null, mockArgs, mockContext);

      expect(result.status).toBe("REJECTED");
    });

    it("should not add user to family when rejected", async () => {
      await respondToJoinRequest(null, mockArgs, mockContext);

      expect(User.updateOne).not.toHaveBeenCalled();
    });
  });

  describe("validation errors", () => {
    it("should fail when join request not found", async () => {
      FamilyJoinRequest.findById().populate().populate.mockResolvedValue(null);

      await expect(
        respondToJoinRequest(null, mockArgs, mockContext)
      ).rejects.toThrow("Join request not found");
    });

    it("should fail when request is inactive", async () => {
      FamilyJoinRequest.findById().populate().populate.mockResolvedValue({
        ...mockJoinRequest,
        isActive: false
      });

      await expect(
        respondToJoinRequest(null, mockArgs, mockContext)
      ).rejects.toThrow("Join request not found");
    });

    it("should fail when request already processed", async () => {
      FamilyJoinRequest.findById().populate().populate.mockResolvedValue({
        ...mockJoinRequest,
        status: "APPROVED"
      });

      await expect(
        respondToJoinRequest(null, mockArgs, mockContext)
      ).rejects.toThrow("Join request has already been responded to");
    });

    it.each(["MEMBER", "ADMIN", undefined])(
      "should fail when the user's role is %s",
      async role => {
        mockContext.auth.user.roleInFamily = role;

        await expect(
          respondToJoinRequest(null, mockArgs, mockContext)
        ).rejects.toThrow("Only family owners can respond to join requests");
      }
    );

    it("should fail when the user is the owner of another family", async () => {
      mockContext.auth.user.familyId = "another-family";

      await expect(
        respondToJoinRequest(null, mockArgs, mockContext)
      ).rejects.toThrow("Only family owners can respond to join requests");
    });
  });

  describe("error handling", () => {
    it("should handle database errors", async () => {
      FamilyJoinRequest.findById().populate().populate.mockRejectedValue(new Error("DB error"));

      await expect(
        respondToJoinRequest(null, mockArgs, mockContext)
      ).rejects.toThrow("Failed to respond to join request");

      expect(consoleErrorSpy).toHaveBeenCalled();
    });

    it("should continue when email fails", async () => {
      sendFamilyJoinResponseEmail.mockRejectedValue(new Error("Email failed"));

      const result = await respondToJoinRequest(null, mockArgs, mockContext);

      expect(result.status).toBe("APPROVED");
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        "Failed to send join response email:",
        "Email failed"
      );
    });
  });
});
