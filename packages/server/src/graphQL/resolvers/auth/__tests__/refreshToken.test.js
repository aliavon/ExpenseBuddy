const { refreshTokenResolver: refreshToken } = require("../refreshToken");
const {
  verifyRefreshToken,
  generateAccessToken,
  generateRefreshToken,
} = require("../../../../auth/jwtUtils");
const {
  isTokenBlacklisted,
  blacklistToken,
} = require("../../../../auth/redisClient");
const { User } = require("../../../../database/schemas");

// Mock external dependencies
jest.mock("../../../../auth/jwtUtils", () => ({
  verifyRefreshToken: jest.fn(),
  generateAccessToken: jest.fn(),
  generateRefreshToken: jest.fn(),
}));
jest.mock("../../../../auth/redisClient");

// Mock database schemas
jest.mock("../../../../database/schemas", () => ({
  User: {
    findOne: jest.fn().mockReturnValue({
      populate: jest.fn(),
    }),
    save: jest.fn(),
  },
}));

describe("refreshToken resolver", () => {
  let mockContext;
  let mockUserQuery;

  beforeEach(() => {
    jest.clearAllMocks();

    mockContext = {};

    // Reset the mock query object
    mockUserQuery = {
      populate: jest.fn(),
    };
    User.findOne.mockReturnValue(mockUserQuery);
  });

  describe("successful token refresh", () => {
    it("should refresh tokens successfully with valid refresh token", async () => {
      const refreshTokenInput = "valid-refresh-token";

      const mockDecodedToken = {
        userId: "user-id",
        email: "john@example.com",
      };

      const mockUser = {
        isEmailVerified: true,
        _id: "user-id",
        email: "john@example.com",
        isActive: true,
        familyId: "family-id",
      };

      isTokenBlacklisted.mockResolvedValue(false);
      verifyRefreshToken.mockReturnValue(mockDecodedToken);
      mockUserQuery.populate.mockResolvedValue(mockUser);
      generateAccessToken.mockReturnValue("new-access-token");
      generateRefreshToken.mockReturnValue("new-refresh-token");

      const result = await refreshToken(
        null,
        { token: refreshTokenInput },
        mockContext
      );

      expect(isTokenBlacklisted).toHaveBeenCalledWith(refreshTokenInput);
      expect(verifyRefreshToken).toHaveBeenCalledWith(refreshTokenInput);

      expect(User.findOne).toHaveBeenCalledWith({
        _id: "user-id",
        isActive: true,
      });
      expect(mockUserQuery.populate).toHaveBeenCalledWith("familyId");

      const payload = {
        userId: "user-id",
        email: "john@example.com",
        familyId: "family-id",
        roleInFamily: undefined,
        tokenVersion: 0,
      };
      expect(generateAccessToken).toHaveBeenCalledWith(payload);
      expect(generateRefreshToken).toHaveBeenCalledWith(payload);
      expect(blacklistToken).toHaveBeenCalledWith(
        refreshTokenInput,
        "refresh_rotated"
      );

      expect(result).toEqual({
        accessToken: "new-access-token",
        refreshToken: "new-refresh-token",
        user: { ...mockUser, id: "user-id", familyId: "family-id" },
      });
    });
  });

  describe("token validation errors", () => {
    it("should throw error for missing refresh token", async () => {
      await expect(
        refreshToken(null, { token: null }, mockContext)
      ).rejects.toThrow("Refresh token is required");

      expect(isTokenBlacklisted).not.toHaveBeenCalled();
      expect(verifyRefreshToken).not.toHaveBeenCalled();
    });

    it("should throw error for empty refresh token", async () => {
      await expect(
        refreshToken(null, { token: "" }, mockContext)
      ).rejects.toThrow("Refresh token is required");
    });

    it("should throw error for blacklisted token", async () => {
      const refreshTokenInput = "blacklisted-token";

      isTokenBlacklisted.mockResolvedValue(true);

      await expect(
        refreshToken(null, { token: refreshTokenInput }, mockContext)
      ).rejects.toThrow("Token has been revoked");

      expect(isTokenBlacklisted).toHaveBeenCalledWith(refreshTokenInput);
      expect(verifyRefreshToken).not.toHaveBeenCalled();
    });

    it("should throw error for invalid/expired token", async () => {
      const refreshTokenInput = "invalid-token";

      isTokenBlacklisted.mockResolvedValue(false);
      verifyRefreshToken.mockImplementation(() => {
        throw new Error("jwt malformed");
      });

      await expect(
        refreshToken(null, { token: refreshTokenInput }, mockContext)
      ).rejects.toThrow("Invalid or expired refresh token");

      expect(isTokenBlacklisted).toHaveBeenCalledWith(refreshTokenInput);
      expect(verifyRefreshToken).toHaveBeenCalledWith(refreshTokenInput);
    });
  });

  describe("user validation errors", () => {
    it("refuses a user whose email is not verified and issues no tokens", async () => {
      isTokenBlacklisted.mockResolvedValue(false);
      verifyRefreshToken.mockReturnValue({ userId: "user-id" });
      mockUserQuery.populate.mockResolvedValue({
        _id: "user-id",
        isActive: true,
        isEmailVerified: false,
      });

      await expect(
        refreshToken(null, { token: "valid-refresh-token" }, mockContext)
      ).rejects.toMatchObject({ extensions: { code: "EMAIL_NOT_VERIFIED" } });

      expect(generateAccessToken).not.toHaveBeenCalled();
      expect(generateRefreshToken).not.toHaveBeenCalled();
    });

    it("should throw error if user not found", async () => {
      const refreshTokenInput = "valid-refresh-token";

      const mockDecodedToken = {
        userId: "nonexistent-user-id",
        email: "john@example.com",
      };

      isTokenBlacklisted.mockResolvedValue(false);
      verifyRefreshToken.mockReturnValue(mockDecodedToken);
      mockUserQuery.populate.mockResolvedValue(null);

      await expect(
        refreshToken(null, { token: refreshTokenInput }, mockContext)
      ).rejects.toThrow("User not found or deactivated");

      expect(User.findOne).toHaveBeenCalledWith({
        _id: "nonexistent-user-id",
        isActive: true,
      });
    });

    it("should throw error if user is deactivated", async () => {
      const refreshTokenInput = "valid-refresh-token";

      const mockDecodedToken = {
        userId: "user-id",
        email: "john@example.com",
      };

      isTokenBlacklisted.mockResolvedValue(false);
      verifyRefreshToken.mockReturnValue(mockDecodedToken);
      mockUserQuery.populate.mockResolvedValue(null); // findOne with isActive: true returns null

      await expect(
        refreshToken(null, { token: refreshTokenInput }, mockContext)
      ).rejects.toThrow("User not found or deactivated");
    });
  });

  describe("database and service errors", () => {
    it("should handle Redis blacklist check errors", async () => {
      const refreshTokenInput = "valid-refresh-token";

      isTokenBlacklisted.mockRejectedValue(new Error("Redis connection error"));

      await expect(
        refreshToken(null, { token: refreshTokenInput }, mockContext)
      ).rejects.toThrow("Redis connection error");
    });

    it("should handle database errors during user lookup", async () => {
      const refreshTokenInput = "valid-refresh-token";

      const mockDecodedToken = {
        userId: "user-id",
        email: "john@example.com",
      };

      isTokenBlacklisted.mockResolvedValue(false);
      verifyRefreshToken.mockReturnValue(mockDecodedToken);
      mockUserQuery.populate.mockRejectedValue(
        new Error("Database connection error")
      );

      await expect(
        refreshToken(null, { token: refreshTokenInput }, mockContext)
      ).rejects.toThrow("Database connection error");
    });

    it("should handle JWT generation errors", async () => {
      const refreshTokenInput = "valid-refresh-token";

      const mockDecodedToken = {
        userId: "user-id",
        email: "john@example.com",
      };

      const mockUser = {
        isEmailVerified: true,
        _id: "user-id",
        email: "john@example.com",
        isActive: true,
      };

      isTokenBlacklisted.mockResolvedValue(false);
      verifyRefreshToken.mockReturnValue(mockDecodedToken);
      mockUserQuery.populate.mockResolvedValue(mockUser);
      generateAccessToken.mockImplementation(() => {
        throw new Error("JWT generation error");
      });

      await expect(
        refreshToken(null, { token: refreshTokenInput }, mockContext)
      ).rejects.toThrow("JWT generation error");
    });
  });

  describe("token security", () => {
    it("should use correct JWT secret for verification", async () => {
      const refreshTokenInput = "valid-refresh-token";

      isTokenBlacklisted.mockResolvedValue(false);
      verifyRefreshToken.mockReturnValue({ userId: "user-id" });
      mockUserQuery.populate.mockResolvedValue({
        _id: "user-id",
        isActive: true,
        isEmailVerified: true,
      });
      generateAccessToken.mockReturnValue("new-access-token");
      generateRefreshToken.mockReturnValue("new-refresh-token");

      await refreshToken(null, { token: refreshTokenInput }, mockContext);

      expect(verifyRefreshToken).toHaveBeenCalledWith(refreshTokenInput);
    });

    it("should generate new tokens for the same user", async () => {
      const refreshTokenInput = "valid-refresh-token";

      const mockDecodedToken = {
        userId: "user-id",
        email: "john@example.com",
      };

      const mockUser = {
        isEmailVerified: true,
        _id: "user-id",
        email: "john@example.com",
        isActive: true,
      };

      isTokenBlacklisted.mockResolvedValue(false);
      verifyRefreshToken.mockReturnValue(mockDecodedToken);
      mockUserQuery.populate.mockResolvedValue(mockUser);
      generateAccessToken.mockReturnValue("new-access-token");
      generateRefreshToken.mockReturnValue("new-refresh-token");

      await refreshToken(null, { token: refreshTokenInput }, mockContext);

      const payload = {
        userId: "user-id",
        email: "john@example.com",
        familyId: null,
        roleInFamily: undefined,
        tokenVersion: 0,
      };
      expect(generateAccessToken).toHaveBeenCalledWith(payload);
      expect(generateRefreshToken).toHaveBeenCalledWith(payload);
    });
  });

  describe("validation", () => {
    it("validates the token argument declared in the SDL", async () => {
      const wrapped = require("../refreshToken");
      await expect(
        wrapped(
          null,
          { input: { refreshToken: "x" } },
          {},
          {
            parentType: "Mutation",
            fieldName: "refreshToken",
          }
        )
      ).rejects.toThrow(/Validation error/);
    });
  });
});
