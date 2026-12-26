const { loadAuthConfig } = require("../authConfig");

const REAL = {
  JWT_ACCESS_SECRET: "a-private-access-secret-value",
  JWT_REFRESH_SECRET: "a-private-refresh-secret-value",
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

  it("reads token lifetimes with defaults", () => {
    const config = loadAuthConfig({ NODE_ENV: "test", JWT_ACCESS_EXPIRY: "5m" });
    expect(config.accessTokenExpiry).toBe("5m");
    expect(config.refreshTokenExpiry).toBe("7d");
  });
});
