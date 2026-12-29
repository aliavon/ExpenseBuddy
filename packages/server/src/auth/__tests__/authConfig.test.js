const { loadAuthConfig } = require("../authConfig");

const REAL = {
  JWT_ACCESS_SECRET: "a-private-access-secret-value-0123456789",
  JWT_REFRESH_SECRET: "a-private-refresh-secret-value-0123456789",
  JWT_EMAIL_SECRET: "a-private-email-secret-value-0123456789",
};

describe("loadAuthConfig", () => {
  let warn;
  beforeEach(() => {
    warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  it.each([
    ["both secrets missing", {}],
    ["access secret missing", { JWT_REFRESH_SECRET: REAL.JWT_REFRESH_SECRET }],
    ["refresh secret missing", { JWT_ACCESS_SECRET: REAL.JWT_ACCESS_SECRET }],
    ["blank secret", { ...REAL, JWT_ACCESS_SECRET: "  " }],
    ["email secret missing", { ...REAL, JWT_EMAIL_SECRET: undefined }],
    [
      "access secret shorter than 32 characters",
      { ...REAL, JWT_ACCESS_SECRET: "short-but-private" },
    ],
    [
      "email secret shorter than 32 characters",
      { ...REAL, JWT_EMAIL_SECRET: "short-but-private" },
    ],
    [
      "the access placeholder of .env.example",
      {
        ...REAL,
        JWT_ACCESS_SECRET: "your-super-secret-access-key-min-32-chars",
      },
    ],
    [
      "the refresh placeholder of .env.example",
      {
        ...REAL,
        JWT_REFRESH_SECRET: "your-super-secret-refresh-key-min-32-chars",
      },
    ],
    [
      "the email placeholder of .env.example",
      {
        ...REAL,
        JWT_EMAIL_SECRET:
          "your-super-secret-email-verification-key-min-32-chars",
      },
    ],
    [
      "public dev access default",
      { ...REAL, JWT_ACCESS_SECRET: "dev-access-secret-change-in-production" },
    ],
    [
      "public dev refresh default",
      {
        ...REAL,
        JWT_REFRESH_SECRET: "dev-refresh-secret-change-in-production",
      },
    ],
  ])("throws in production with %s", (_name, env) => {
    expect(() => loadAuthConfig({ NODE_ENV: "production", ...env })).toThrow(
      /NODE_ENV=production/
    );
  });

  it("loads in production with private secrets", () => {
    const config = loadAuthConfig({ NODE_ENV: "production", ...REAL });
    expect(config.accessTokenSecret).toBe(REAL.JWT_ACCESS_SECRET);
    expect(config.refreshTokenSecret).toBe(REAL.JWT_REFRESH_SECRET);
    expect(warn).not.toHaveBeenCalled();
  });

  it("falls back to dev secrets outside production and warns", () => {
    const config = loadAuthConfig({ NODE_ENV: "development" });
    expect(config.accessTokenSecret).toMatch(/^dev-access/);
    expect(config.refreshTokenSecret).toMatch(/^dev-refresh/);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("stays quiet under NODE_ENV=test", () => {
    loadAuthConfig({ NODE_ENV: "test" });
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ["production", "closed"],
    ["development", "open"],
    ["test", "open"],
  ])("defaults the revocation fail mode in %s to %s", (NODE_ENV, mode) => {
    const env =
      NODE_ENV === "production" ? { NODE_ENV, ...REAL } : { NODE_ENV };
    expect(loadAuthConfig(env).revocationFailMode).toBe(mode);
  });

  it("lets REVOCATION_FAIL_MODE override the default and rejects other values", () => {
    expect(
      loadAuthConfig({ NODE_ENV: "test", REVOCATION_FAIL_MODE: "closed" })
        .revocationFailMode
    ).toBe("closed");
    expect(() =>
      loadAuthConfig({ NODE_ENV: "test", REVOCATION_FAIL_MODE: "maybe" })
    ).toThrow(/REVOCATION_FAIL_MODE/);
  });

  it("reads token lifetimes with defaults", () => {
    const config = loadAuthConfig({
      NODE_ENV: "test",
      JWT_ACCESS_EXPIRY: "5m",
    });
    expect(config.accessTokenExpiry).toBe("5m");
    expect(config.refreshTokenExpiry).toBe("7d");
  });
});
