const { logoutResolver: logout } = require("../logout");
const { verifyRefreshToken } = require("../../../../auth/jwtUtils");
const { blacklistToken } = require("../../../../auth/redisClient");

jest.mock("../../../../auth/jwtUtils");
jest.mock("../../../../auth/redisClient");

describe("logout resolver", () => {
  let mockContext;

  beforeEach(() => {
    jest.clearAllMocks();
    mockContext = {
      auth: {
        isAuthenticated: true,
        token: "valid-jwt-token",
        user: { id: "user-id", email: "john@example.com" },
      },
    };
  });

  describe("successful logout", () => {
    it("blacklists the access token from the auth context", async () => {
      blacklistToken.mockResolvedValue(true);

      const result = await logout(null, {}, mockContext);

      expect(blacklistToken).toHaveBeenCalledTimes(1);
      expect(blacklistToken).toHaveBeenCalledWith(
        "valid-jwt-token",
        "user_logout"
      );
      expect(result).toBe(true);
    });

    it("does not need request headers (a Fetch Headers object has no .authorization)", async () => {
      mockContext.request = { headers: new Headers() };
      blacklistToken.mockResolvedValue(true);

      await expect(logout(null, {}, mockContext)).resolves.toBe(true);
    });

    it("also blacklists the user's own refresh token", async () => {
      blacklistToken.mockResolvedValue(true);
      verifyRefreshToken.mockReturnValue({ userId: "user-id" });

      await logout(null, { refreshToken: "refresh-jwt" }, mockContext);

      expect(blacklistToken).toHaveBeenCalledWith("refresh-jwt", "user_logout");
      expect(blacklistToken).toHaveBeenCalledTimes(2);
    });

    it("ignores a refresh token of another user", async () => {
      blacklistToken.mockResolvedValue(true);
      verifyRefreshToken.mockReturnValue({ userId: "someone-else" });

      await expect(
        logout(null, { refreshToken: "refresh-jwt" }, mockContext)
      ).resolves.toBe(true);

      expect(blacklistToken).toHaveBeenCalledTimes(1);
    });

    it("ignores an invalid refresh token", async () => {
      blacklistToken.mockResolvedValue(true);
      verifyRefreshToken.mockImplementation(() => {
        throw new Error("jwt malformed");
      });

      await expect(
        logout(null, { refreshToken: "junk" }, mockContext)
      ).resolves.toBe(true);

      expect(blacklistToken).toHaveBeenCalledTimes(1);
    });
  });

  describe("authentication errors", () => {
    it("throws if the user is not authenticated", async () => {
      mockContext.auth = { isAuthenticated: false };

      await expect(logout(null, {}, mockContext)).rejects.toThrow(
        "Authentication required"
      );
      expect(blacklistToken).not.toHaveBeenCalled();
    });

    it("throws if the auth context is missing", async () => {
      mockContext.auth = null;

      await expect(logout(null, {}, mockContext)).rejects.toThrow(
        "Authentication required"
      );
      expect(blacklistToken).not.toHaveBeenCalled();
    });

    it("throws if an authenticated context carries no token", async () => {
      delete mockContext.auth.token;

      await expect(logout(null, {}, mockContext)).rejects.toThrow(
        "No authorization header found"
      );
      expect(blacklistToken).not.toHaveBeenCalled();
    });
  });

  describe("redis blacklist errors", () => {
    it("throws Logout failed if blacklisting fails", async () => {
      blacklistToken.mockRejectedValue(new Error("Redis connection error"));
      const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation();

      await expect(logout(null, {}, mockContext)).rejects.toThrow(
        "Logout failed"
      );
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "Failed to blacklist token during logout:",
        expect.any(Error)
      );

      consoleErrorSpy.mockRestore();
    });

    it("treats a blacklist service returning false as success", async () => {
      blacklistToken.mockResolvedValue(false);

      await expect(logout(null, {}, mockContext)).resolves.toBe(true);
    });
  });
});
