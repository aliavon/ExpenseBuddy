const yoga = require("../index");
const { User } = require("../../database/schemas");

// The blacklist lives in Redis; a Set stands in for it
// jest only lets a mock factory read variables whose name starts with "mock"
const mockBlacklisted = new Set();
jest.mock("../../auth/redisClient", () => ({
  ...jest.requireActual("../../auth/redisClient"),
  isTokenBlacklisted: jest.fn(async (token) => mockBlacklisted.has(token)),
  blacklistToken: jest.fn(async (token) => {
    mockBlacklisted.add(token);
  }),
}));

const EMAIL = "cookie@example.com";
const PASSWORD = "Str0ng!Passw0rd";

async function graphql(
  query,
  { cookie, accessToken, url = "http://localhost/graphql", headers = {} } = {}
) {
  const response = await yoga.fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: JSON.stringify({ query }),
  });
  const setCookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie")].filter(Boolean);
  return { body: await response.json(), setCookies };
}

const LOGIN = `mutation { login(input: { email: "${EMAIL}", password: "${PASSWORD}" }) { accessToken refreshToken user { id } } }`;
const REFRESH =
  "mutation { refreshToken { accessToken refreshToken user { id } } }";
const LOGOUT = "mutation { logout }";

const cookieOf = (setCookie) => setCookie.split(";")[0];
const refreshCookieOf = (setCookies) =>
  setCookies.find((c) => c.startsWith("refresh_token="));

describe("the refresh token cookie", () => {
  beforeEach(async () => {
    mockBlacklisted.clear();
    jest.spyOn(console, "warn").mockImplementation();
    await User.create({
      firstName: "Cora",
      lastName: "Cookie",
      email: EMAIL,
      password: PASSWORD,
      isEmailVerified: true,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.COOKIE_SECURE;
    delete process.env.TRUST_PROXY;
  });

  it("login sets an httpOnly SameSite=Strict cookie scoped to /graphql and keeps the token out of the body", async () => {
    const { body, setCookies } = await graphql(LOGIN);

    expect(body.errors).toBeUndefined();
    expect(body.data.login.accessToken).toEqual(expect.any(String));
    expect(body.data.login.refreshToken).toBeNull();
    const cookie = refreshCookieOf(setCookies);
    expect(cookie).toMatch(/; HttpOnly/);
    expect(cookie).toMatch(/; SameSite=Strict/);
    expect(cookie).toMatch(/; Path=\/graphql(;|$)/);
    const maxAge = Number(cookie.match(/Max-Age=(\d+)/)[1]);
    expect(maxAge).toBeGreaterThan(6 * 24 * 3600);
    expect(maxAge).toBeLessThanOrEqual(7 * 24 * 3600);
  });

  it("is Secure over HTTPS and not over plain HTTP", async () => {
    const plain = await graphql(LOGIN, { url: "http://localhost/graphql" });
    const secure = await graphql(LOGIN, { url: "https://example.com/graphql" });

    expect(refreshCookieOf(plain.setCookies)).not.toMatch(/Secure/);
    expect(refreshCookieOf(secure.setCookies)).toMatch(/; Secure/);
  });

  it("is Secure behind a trusted proxy that terminated TLS, and COOKIE_SECURE overrides", async () => {
    process.env.TRUST_PROXY = "true";
    const proxied = await graphql(LOGIN, {
      headers: { "x-forwarded-proto": "https" },
    });
    expect(refreshCookieOf(proxied.setCookies)).toMatch(/; Secure/);

    delete process.env.TRUST_PROXY;
    const untrusted = await graphql(LOGIN, {
      headers: { "x-forwarded-proto": "https" },
    });
    expect(refreshCookieOf(untrusted.setCookies)).not.toMatch(/Secure/);

    process.env.COOKIE_SECURE = "true";
    expect(refreshCookieOf((await graphql(LOGIN)).setCookies)).toMatch(
      /; Secure/
    );
    process.env.COOKIE_SECURE = "false";
    expect(
      refreshCookieOf(
        (await graphql(LOGIN, { url: "https://example.com/graphql" }))
          .setCookies
      )
    ).not.toMatch(/Secure/);
  });

  it("refreshToken reads the cookie, rotates it and refuses the old one", async () => {
    const login = await graphql(LOGIN);
    const oldCookie = cookieOf(refreshCookieOf(login.setCookies));

    const refreshed = await graphql(REFRESH, { cookie: oldCookie });

    expect(refreshed.body.errors).toBeUndefined();
    expect(refreshed.body.data.refreshToken.accessToken).toEqual(
      expect.any(String)
    );
    expect(refreshed.body.data.refreshToken.refreshToken).toBeNull();
    const newCookie = cookieOf(refreshCookieOf(refreshed.setCookies));
    expect(newCookie).not.toBe(oldCookie);

    const replay = await graphql(REFRESH, { cookie: oldCookie });
    expect(replay.body.errors[0].extensions.code).toMatch(
      /TOKEN_REVOKED|INVALID_REFRESH_TOKEN/
    );
    expect(refreshCookieOf(replay.setCookies)).toMatch(/Max-Age=0/);

    expect(
      (await graphql(REFRESH, { cookie: newCookie })).body.errors
    ).toBeUndefined();
  });

  it("refreshToken without a cookie or token is refused and sets nothing", async () => {
    const { body, setCookies } = await graphql(REFRESH);

    expect(body.errors[0].extensions.code).toBe("MISSING_REFRESH_TOKEN");
    expect(setCookies).toEqual([]);
  });

  it("logout clears the cookie and the old refresh token is refused afterwards", async () => {
    const login = await graphql(LOGIN);
    const cookie = cookieOf(refreshCookieOf(login.setCookies));
    const { accessToken } = login.body.data.login;

    const out = await graphql(LOGOUT, { cookie, accessToken });

    expect(out.body.data.logout).toBe(true);
    expect(refreshCookieOf(out.setCookies)).toMatch(/Max-Age=0/);
    expect(refreshCookieOf(out.setCookies)).toMatch(/Path=\/graphql/);
    const after = await graphql(REFRESH, { cookie });
    expect(after.body.errors[0].extensions.code).toMatch(
      /TOKEN_REVOKED|INVALID_REFRESH_TOKEN/
    );
  });

  it("logout still ends the session when only the refresh cookie is left", async () => {
    const login = await graphql(LOGIN);
    const cookie = cookieOf(refreshCookieOf(login.setCookies));

    const out = await graphql(LOGOUT, { cookie });

    expect(out.body.data.logout).toBe(true);
    expect(refreshCookieOf(out.setCookies)).toMatch(/Max-Age=0/);
    expect((await graphql(REFRESH, { cookie })).body.errors).toBeDefined();
  });

  it("logout with neither an access token nor a valid cookie is refused", async () => {
    const out = await graphql(LOGOUT, { cookie: "refresh_token=not-a-token" });

    expect(out.body.errors[0].extensions.code).toBe("UNAUTHENTICATED");
  });

  it("does not take another cookie for the refresh token", async () => {
    const { body } = await graphql(REFRESH, {
      cookie: "other=abc; refresh_tokenx=zzz",
    });

    expect(body.errors[0].extensions.code).toBe("MISSING_REFRESH_TOKEN");
  });
});
