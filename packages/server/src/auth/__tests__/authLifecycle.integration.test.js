// Walks the whole account lifecycle through the real Yoga instance with HTTP-shaped requests:
// the real Redis client talks to an in-memory Redis over TCP, the real resolvers and token code run,
// and the only fake is the SMTP transport, which records the messages. No internal auth function
// is spied on or replaced.
const mockSent = [];
jest.mock("nodemailer", () => ({
  createTransport: () => ({
    sendMail: async (message) => {
      mockSent.push(message);
      return { messageId: `test-${mockSent.length}` };
    },
    verify: async () => true,
  }),
}));

const { startFakeRedis } = require("../../../test-support/fake-redis");

const OWNER_PASSWORD = "Str0ng!Passw0rd";
const NEW_PASSWORD = "An0ther!Passw0rd";
const MEMBER_PASSWORD = "M3mber!Passw0rd";

let fakeRedis;
let yoga;
let Currency;

beforeAll(async () => {
  fakeRedis = await startFakeRedis(0);
  process.env.REDIS_URL = `redis://127.0.0.1:${fakeRedis.port}`;
  process.env.JWT_ACCESS_SECRET = "lifecycle-access-secret";
  process.env.JWT_REFRESH_SECRET = "lifecycle-refresh-secret";
  yoga = require("../../server");
  ({ Currency } = require("../../database/schemas"));
});

afterAll(async () => {
  await require("../redisClient").disconnectRedis();
  await new Promise((resolve) => fakeRedis.server.close(resolve));
});

const post = async ({ query, variables, token, cookie }) => {
  const response = await yoga.fetch("http://localhost/graphql", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();
  const setCookie = response.headers.getSetCookie
    ? response.headers.getSetCookie()
    : [];
  const refresh = setCookie
    .map((header) => header.split(";")[0])
    .find((pair) => pair.startsWith("refresh_token="));
  return { body, refreshCookie: refresh, setCookie };
};

const ok = ({ body }) => {
  expect(body.errors).toBeUndefined();
  return body.data;
};
const failed = ({ body }) => {
  expect(body.errors).toBeDefined();
  return body.errors[0];
};

const REGISTER = `mutation($input: RegisterInput!) { register(input: $input) { success message } }`;
const LOGIN = `mutation($input: LoginInput!) { login(input: $input) { accessToken refreshToken user { id email isEmailVerified familyId } } }`;
const ME = `{ me { id email familyId roleInFamily } }`;

const lastMailTo = (address, subjectPart) =>
  [...mockSent]
    .reverse()
    .find(
      (mail) =>
        String(mail.to).includes(address) &&
        (!subjectPart || mail.subject.includes(subjectPart))
    );
const tokenFrom = (mail, pattern) => {
  const match = (mail.html + mail.text).match(pattern);
  expect(match).not.toBeNull();
  return match[1];
};

describe("account lifecycle through the real server", () => {
  // jest.setup.js empties every collection before each test, so the whole walk is a single test
  const owner = { email: "lifecycle.owner@example.com" };
  const member = { email: "lifecycle.member@example.com" };
  let familyId;
  let joinRequestId;

  const registerAndVerify = async (who, firstName, password) => {
    ok(
      await post({
        query: REGISTER,
        variables: {
          input: {
            firstName,
            lastName: "Lifecycle",
            email: who.email,
            password,
          },
        },
      })
    );
    const mail = lastMailTo(who.email, "Verify");
    const token = tokenFrom(mail, /verify-email\?token=([\w.-]+)/);
    expect(
      ok(
        await post({
          query: `mutation($t: String!) { verifyEmail(token: $t) }`,
          variables: { t: token },
        })
      ).verifyEmail
    ).toBe(true);
    return token;
  };

  const logIn = async (who, password) => {
    const result = await post({
      query: LOGIN,
      variables: { input: { email: who.email, password } },
    });
    const data = ok(result).login;
    // over HTTP the refresh token travels in an httpOnly cookie, never in the body
    expect(data.refreshToken).toBeNull();
    expect(result.refreshCookie).toBeDefined();
    expect(result.setCookie.join(";")).toMatch(/HttpOnly/i);
    return {
      accessToken: data.accessToken,
      cookie: result.refreshCookie,
      user: data.user,
    };
  };

  const step1 = async () => {
    // registers; the account exists but cannot sign in until its email is verified
    ok(
      await post({
        query: REGISTER,
        variables: {
          input: {
            firstName: "Olga",
            lastName: "Lifecycle",
            email: owner.email,
            password: OWNER_PASSWORD,
          },
        },
      })
    );
    const refused = failed(
      await post({
        query: LOGIN,
        variables: { input: { email: owner.email, password: OWNER_PASSWORD } },
      })
    );
    expect(refused.extensions.code).toBe("EMAIL_NOT_VERIFIED");
  };

  const step2 = async () => {
    // verifies the email with the emailed link, once
    const mail = lastMailTo(owner.email, "Verify");
    const token = tokenFrom(mail, /verify-email\?token=([\w.-]+)/);
    const verify = () =>
      post({
        query: `mutation($t: String!) { verifyEmail(token: $t) }`,
        variables: { t: token },
      });
    expect(ok(await verify()).verifyEmail).toBe(true);
    failed(await verify());
  };

  const step3 = async () => {
    // logs in, then refreshes with the cookie and rotates it
    owner.session = await logIn(owner, OWNER_PASSWORD);
    expect(owner.session.user.isEmailVerified).toBe(true);
    expect(
      ok(await post({ query: ME, token: owner.session.accessToken })).me.email
    ).toBe(owner.email);

    const refreshed = await post({
      query: `mutation { refreshToken { accessToken user { id } } }`,
      cookie: owner.session.cookie,
    });
    const next = ok(refreshed).refreshToken;
    expect(next.accessToken).toBeTruthy();
    expect(refreshed.refreshCookie).toBeDefined();
    expect(refreshed.refreshCookie).not.toBe(owner.session.cookie);

    // the rotated-out refresh cookie no longer works
    failed(
      await post({
        query: `mutation { refreshToken { accessToken } }`,
        cookie: owner.session.cookie,
      })
    );
    owner.session = {
      ...owner.session,
      accessToken: next.accessToken,
      cookie: refreshed.refreshCookie,
    };
  };

  const step4 = async () => {
    // logs out: the access token and the refresh cookie both stop working
    const session = await logIn(owner, OWNER_PASSWORD);
    expect(
      ok(await post({ query: ME, token: session.accessToken })).me.email
    ).toBe(owner.email);

    expect(
      ok(
        await post({
          query: `mutation { logout }`,
          token: session.accessToken,
          cookie: session.cookie,
        })
      ).logout
    ).toBe(true);

    failed(await post({ query: ME, token: session.accessToken }));
    failed(
      await post({
        query: `mutation { refreshToken { accessToken } }`,
        cookie: session.cookie,
      })
    );
  };

  const step5 = async () => {
    // resets a forgotten password with the emailed link, once, and ends old sessions
    const before = await logIn(owner, OWNER_PASSWORD);

    expect(
      ok(
        await post({
          query: `mutation($e: String!) { requestPasswordReset(email: $e) }`,
          variables: { e: owner.email },
        })
      ).requestPasswordReset
    ).toBe(true);
    const token = tokenFrom(
      lastMailTo(owner.email, "assword"),
      /auth\/reset\/([\w.-]+)/
    );

    const reset = () =>
      post({
        query: `mutation($i: ResetPasswordInput!) { resetPassword(input: $i) }`,
        variables: { i: { token, newPassword: NEW_PASSWORD } },
      });
    expect(ok(await reset()).resetPassword).toBe(true);
    failed(await reset());

    failed(await post({ query: ME, token: before.accessToken }));
    failed(
      await post({
        query: `mutation { refreshToken { accessToken } }`,
        cookie: before.cookie,
      })
    );
    failed(
      await post({
        query: LOGIN,
        variables: { input: { email: owner.email, password: OWNER_PASSWORD } },
      })
    );
    owner.session = await logIn(owner, NEW_PASSWORD);
  };

  const step6 = async () => {
    // creates a family and becomes its owner
    const family = ok(
      await post({
        query: `mutation($i: CreateFamilyInput!) { createFamily(input: $i) { id name inviteCode currency { code } } }`,
        variables: { i: { name: "Lifecycle Family", description: "" } },
        token: owner.session.accessToken,
      })
    ).createFamily;
    familyId = family.id;
    expect(family.name).toBe("Lifecycle Family");
    // the setup form sends no currency, so the deployment default applies
    expect(family.currency.code).toBe("PLN");

    // the access token was issued before the family existed; a refresh carries the new membership
    const refreshed = ok(
      await post({
        query: `mutation { refreshToken { accessToken user { familyId roleInFamily } } }`,
        cookie: owner.session.cookie,
      })
    ).refreshToken;
    expect(refreshed.user.familyId).toBe(familyId);
    expect(refreshed.user.roleInFamily).toBe("OWNER");
    owner.session.accessToken = refreshed.accessToken;
  };

  const step7 = async () => {
    // lets a second user ask to join and the owner approve
    await registerAndVerify(member, "Marek", MEMBER_PASSWORD);
    member.session = await logIn(member, MEMBER_PASSWORD);
    expect(member.session.user.familyId).toBeNull();

    expect(
      ok(
        await post({
          query: `mutation($f: ID!) { requestJoinFamily(familyId: $f) }`,
          variables: { f: familyId },
          token: member.session.accessToken,
        })
      ).requestJoinFamily
    ).toBe(true);
    expect(lastMailTo(owner.email, "")).toBeDefined();

    // a member who is not the owner cannot see or answer the request
    const incomingForMember = await post({
      query: `{ incomingJoinRequests { id } }`,
      token: member.session.accessToken,
    });
    expect(
      incomingForMember.body.data?.incomingJoinRequests ?? []
    ).toHaveLength(0);

    const incoming = ok(
      await post({
        query: `{ incomingJoinRequests { id status user { email } family { id } } }`,
        token: owner.session.accessToken,
      })
    ).incomingJoinRequests;
    expect(incoming).toHaveLength(1);
    expect(incoming[0].user.email).toBe(member.email);
    expect(incoming[0].status).toBe("PENDING");
    joinRequestId = incoming[0].id;

    failed(
      await post({
        query: `mutation($i: RespondToJoinRequestInput!) { respondToJoinRequest(input: $i) { id } }`,
        variables: { i: { requestId: joinRequestId, response: "APPROVE" } },
        token: member.session.accessToken,
      })
    );

    const approved = ok(
      await post({
        query: `mutation($i: RespondToJoinRequestInput!) { respondToJoinRequest(input: $i) { id status } }`,
        variables: { i: { requestId: joinRequestId, response: "APPROVE" } },
        token: owner.session.accessToken,
      })
    ).respondToJoinRequest;
    expect(approved.status).toBe("APPROVED");
  };

  const step8 = async () => {
    // shows the approved member in the family after the next refresh
    const refreshed = ok(
      await post({
        query: `mutation { refreshToken { accessToken user { familyId roleInFamily } } }`,
        cookie: member.session.cookie,
      })
    ).refreshToken;
    expect(refreshed.user.familyId).toBe(familyId);
    expect(refreshed.user.roleInFamily).toBe("MEMBER");

    const members = ok(
      await post({
        query: `{ familyMembers { email } }`,
        token: owner.session.accessToken,
      })
    ).familyMembers.map((entry) => entry.email);
    expect(members.sort()).toEqual([owner.email, member.email].sort());
  };

  it("walks register, verify, login, refresh, logout, password reset, family creation and join approval", async () => {
    await Currency.create({ code: "PLN", name: "Zloty", symbol: "zl" });
    await step1();
    await step2();
    await step3();
    await step4();
    await step5();
    await step6();
    await step7();
    await step8();
  });
});
