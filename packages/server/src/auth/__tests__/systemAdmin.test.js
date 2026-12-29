const { isSystemAdmin, requireSystemAdmin } = require("../systemAdmin");

describe("system administrator check", () => {
  const original = process.env.SYSTEM_ADMIN_EMAILS;
  const user = (overrides = {}) =>
    global.createMockUser({ email: "boss@example.com", ...overrides });

  afterEach(() => {
    process.env.SYSTEM_ADMIN_EMAILS = original;
  });

  it("accepts a verified active user whose email is in the list, ignoring case and spaces", () => {
    process.env.SYSTEM_ADMIN_EMAILS = " a@example.com , BOSS@example.com ";
    expect(isSystemAdmin(user())).toBe(true);
  });

  it("refuses an unlisted email", () => {
    process.env.SYSTEM_ADMIN_EMAILS = "a@example.com";
    expect(isSystemAdmin(user())).toBe(false);
  });

  it("refuses a listed email that is not verified", () => {
    process.env.SYSTEM_ADMIN_EMAILS = "boss@example.com";
    expect(isSystemAdmin(user({ isEmailVerified: false }))).toBe(false);
  });

  it("refuses a deactivated user", () => {
    process.env.SYSTEM_ADMIN_EMAILS = "boss@example.com";
    expect(isSystemAdmin(user({ isActive: false }))).toBe(false);
  });

  it.each([undefined, "", " , ,"])(
    "nobody is admin when the list is %p",
    (v) => {
      if (v === undefined) delete process.env.SYSTEM_ADMIN_EMAILS;
      else process.env.SYSTEM_ADMIN_EMAILS = v;
      expect(isSystemAdmin(user())).toBe(false);
    }
  );

  it("requireSystemAdmin throws FORBIDDEN for a signed-in non-admin", () => {
    process.env.SYSTEM_ADMIN_EMAILS = "a@example.com";
    const context = global.createMockContext({
      auth: { isAuthenticated: true, user: user() },
    });

    expect(() => requireSystemAdmin(context)).toThrow(
      expect.objectContaining({ extensions: { code: "FORBIDDEN" } })
    );
  });

  it("requireSystemAdmin returns the auth for an admin", () => {
    process.env.SYSTEM_ADMIN_EMAILS = "boss@example.com";
    const context = global.createMockContext({
      auth: { isAuthenticated: true, user: user() },
    });

    expect(requireSystemAdmin(context).user.email).toBe("boss@example.com");
  });
});
