const crypto = require("crypto");
const {
  generateInviteCode,
  inviteCodeExpiry,
  INVITE_CODE_TTL_MS,
} = require("../inviteCodeGenerator");

describe("generateInviteCode", () => {
  it("returns 16 uppercase hex characters, the shape the join validators accept", () => {
    expect(generateInviteCode()).toMatch(/^[A-F0-9]{16}$/);
  });

  it("draws from crypto, not Math.random", () => {
    const random = jest.spyOn(Math, "random");
    const bytes = jest.spyOn(crypto, "randomBytes");

    generateInviteCode();

    expect(random).not.toHaveBeenCalled();
    expect(bytes).toHaveBeenCalledWith(8);
    jest.restoreAllMocks();
  });

  it("does not repeat over many calls", () => {
    const codes = new Set(Array.from({ length: 2000 }, generateInviteCode));
    expect(codes.size).toBe(2000);
  });
});

describe("inviteCodeExpiry", () => {
  it("is 30 days after the given time", () => {
    expect(inviteCodeExpiry(1000).getTime()).toBe(1000 + INVITE_CODE_TTL_MS);
    expect(INVITE_CODE_TTL_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it("defaults to a moment in the future", () => {
    expect(inviteCodeExpiry().getTime()).toBeGreaterThan(Date.now());
  });
});
