const mockSendMail = jest.fn(async () => ({ messageId: "x" }));
jest.mock("nodemailer", () => ({
  createTransport: jest.fn(() => ({
    sendMail: mockSendMail,
    verify: jest.fn(),
  })),
}));

const email = require("../emailService");
const { escapeHtml, stripLineBreaks } = require("../../utils/escapeHtml");

const SCRIPT = "<script>x</script>";
const ESCAPED = "&lt;script&gt;x&lt;/script&gt;";

// Every mailer, with the script payload in each field a user controls
const MAILERS = [
  [
    "sendVerificationEmail",
    () => email.sendVerificationEmail("a@example.com", "tok", SCRIPT),
  ],
  [
    "sendPasswordResetEmail",
    () => email.sendPasswordResetEmail("a@example.com", "tok", SCRIPT),
  ],
  [
    "sendFamilyInvitationEmail",
    () =>
      email.sendFamilyInvitationEmail(
        "a@example.com",
        "tok",
        SCRIPT,
        SCRIPT,
        "MEMBER"
      ),
  ],
  [
    "sendFamilyJoinRequestEmail",
    () =>
      email.sendFamilyJoinRequestEmail(
        "a@example.com",
        SCRIPT,
        { firstName: SCRIPT, lastName: SCRIPT, email: SCRIPT },
        SCRIPT
      ),
  ],
  [
    "sendFamilyJoinResponseEmail (approved)",
    () =>
      email.sendFamilyJoinResponseEmail(
        "a@example.com",
        SCRIPT,
        true,
        SCRIPT,
        SCRIPT
      ),
  ],
  [
    "sendFamilyJoinResponseEmail (rejected)",
    () =>
      email.sendFamilyJoinResponseEmail(
        "a@example.com",
        SCRIPT,
        false,
        SCRIPT,
        SCRIPT
      ),
  ],
  [
    "sendEmailChangeRequestEmail",
    () => email.sendEmailChangeRequestEmail("a@example.com", SCRIPT, SCRIPT),
  ],
  [
    "sendEmailChangeConfirmationEmail",
    () =>
      email.sendEmailChangeConfirmationEmail("a@example.com", SCRIPT, "tok"),
  ],
];

describe("email HTML escaping", () => {
  beforeEach(() => mockSendMail.mockClear());

  it.each(MAILERS)(
    "%s escapes user text and emits no raw tag",
    async (_n, send) => {
      await send();

      const { html } = mockSendMail.mock.calls[0][0];
      expect(html).not.toContain(SCRIPT);
      expect(html).not.toContain("<script");
      expect(html).toContain(ESCAPED);
    }
  );

  it("the table covers every exported mailer", () => {
    const mailers = Object.keys(email).filter(
      (k) => /^send/.test(k) && k !== "sendTestEmail"
    );
    const covered = new Set(MAILERS.map(([name]) => name.split(" ")[0]));
    expect(mailers.filter((m) => !covered.has(m))).toEqual([]);
  });

  it("the plain-text part keeps the user's text as typed", async () => {
    await email.sendVerificationEmail("a@example.com", "tok", "Tom & <Jerry>");

    const { html, text } = mockSendMail.mock.calls[0][0];
    expect(html).toContain("Tom &amp; &lt;Jerry&gt;");
    expect(text).toContain("Tom & <Jerry>");
  });
});

describe("email header values", () => {
  beforeEach(() => mockSendMail.mockClear());

  it("sends a subject built from a family name without the line break", async () => {
    await email.sendFamilyInvitationEmail(
      "a@example.com",
      "tok",
      "Fam\r\nBcc: evil@example.com",
      "Inviter",
      "MEMBER"
    );

    const { subject } = mockSendMail.mock.calls[0][0];
    expect(subject).not.toMatch(/[\r\n]/);
    expect(subject).toContain("Fam Bcc: evil@example.com");
  });

  it("sends a response subject without the line break", async () => {
    await email.sendFamilyJoinResponseEmail(
      "a@example.com",
      "Fam\nX-Injected: 1",
      true,
      "",
      "Owner"
    );

    expect(mockSendMail.mock.calls[0][0].subject).not.toMatch(/[\r\n]/);
  });

  it("sends a recipient address without the line break", async () => {
    await email.sendTestEmail("a@example.com\r\nBcc: evil@example.com");

    const { to } = mockSendMail.mock.calls[0][0];
    expect(to).not.toMatch(/[\r\n]/);
  });

  it("every mailer sends all of its header fields without line breaks", async () => {
    const evil = "x\r\ny";
    await email.sendVerificationEmail(evil, "tok", "n");
    await email.sendPasswordResetEmail(evil, "tok", "n");
    await email.sendEmailChangeRequestEmail(evil, "n", evil);

    for (const [options] of mockSendMail.mock.calls) {
      for (const field of ["from", "to", "subject"]) {
        expect(options[field]).not.toMatch(/[\r\n]/);
      }
    }
  });
});

describe("escapeHtml and stripLineBreaks", () => {
  it("escapes the five HTML-significant characters", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#39;");
  });

  it("treats null and undefined as empty", () => {
    expect(escapeHtml(null)).toBe("");
    expect(stripLineBreaks(undefined)).toBe("");
  });

  it("replaces runs of CR and LF with one space", () => {
    expect(stripLineBreaks("a\r\n\r\nb\nc")).toBe("a b c");
  });
});
