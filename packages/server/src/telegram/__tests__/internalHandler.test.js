const { EventEmitter } = require("events");
const ERROR_CODES = require("../../constants/errorCodes");
const {
  handleInternalTelegramRequest,
  isTelegramInternalPath,
  ROUTES,
} = require("../internalHandler");

jest.mock("../linkService", () => ({
  previewLink: jest.fn(),
  confirmLink: jest.fn(),
  rejectLink: jest.fn(),
}));

const { previewLink, confirmLink, rejectLink } = require("../linkService");

function createReq({ method = "POST", url, headers = {}, body } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = headers;
  req.destroy = jest.fn();

  process.nextTick(() => {
    if (body != null) {
      req.emit("data", Buffer.from(body));
    }
    req.emit("end");
  });

  return req;
}

function createRes() {
  const res = {
    writeHead: jest.fn(),
    end: jest.fn(),
  };
  return res;
}

function parsedBody(res) {
  return JSON.parse(res.end.mock.calls[0][0]);
}

describe("internalHandler", () => {
  const secret = "s".repeat(32);

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.TELEGRAM_BOT_SECRET = secret;
  });

  afterEach(() => {
    delete process.env.TELEGRAM_BOT_SECRET;
  });

  describe("isTelegramInternalPath", () => {
    it("matches only the internal telegram prefix", () => {
      expect(isTelegramInternalPath("/internal/telegram")).toBe(true);
      expect(isTelegramInternalPath("/internal/telegram/link/preview")).toBe(
        true
      );
      expect(
        isTelegramInternalPath("/internal/telegram/link/preview?x=1")
      ).toBe(true);
      expect(isTelegramInternalPath("/internal/telegrambot")).toBe(false);
      expect(isTelegramInternalPath("/graphql")).toBe(false);
      expect(isTelegramInternalPath(undefined)).toBe(false);
    });
  });

  it("rejects non-POST methods", async () => {
    const req = createReq({
      method: "GET",
      url: ROUTES.PREVIEW,
      headers: { authorization: `Bearer ${secret}` },
    });
    const res = createRes();

    await handleInternalTelegramRequest(req, res);

    expect(res.writeHead).toHaveBeenCalledWith(
      405,
      expect.objectContaining({
        "Content-Type": "application/json; charset=utf-8",
      })
    );
    expect(parsedBody(res).error.code).toBe("METHOD_NOT_ALLOWED");
    expect(previewLink).not.toHaveBeenCalled();
  });

  it("rejects unauthorized requests before reading business logic", async () => {
    const req = createReq({
      url: ROUTES.PREVIEW,
      headers: { authorization: "Bearer wrong-secret-wrong-secret-wrong" },
      body: JSON.stringify({ token: "abc" }),
    });
    const res = createRes();

    await handleInternalTelegramRequest(req, res);

    expect(res.writeHead.mock.calls[0][0]).toBe(401);
    expect(previewLink).not.toHaveBeenCalled();
  });

  it("returns preview data without forwarding extra fields", async () => {
    previewLink.mockResolvedValue({
      displayName: "Anna",
      expiresAt: "2026-08-19T12:00:00.000Z",
    });

    const req = createReq({
      url: ROUTES.PREVIEW,
      headers: { authorization: `Bearer ${secret}` },
      body: JSON.stringify({ token: "valid_token_value_12345" }),
    });
    const res = createRes();

    await handleInternalTelegramRequest(req, res);

    expect(previewLink).toHaveBeenCalledWith("valid_token_value_12345");
    expect(res.writeHead.mock.calls[0][0]).toBe(200);
    expect(parsedBody(res)).toEqual({
      ok: true,
      data: {
        displayName: "Anna",
        expiresAt: "2026-08-19T12:00:00.000Z",
      },
    });
    expect(JSON.stringify(parsedBody(res))).not.toMatch(/@/);
  });

  it("confirms a link with chatId and username", async () => {
    confirmLink.mockResolvedValue({ linked: true, username: "anna_k" });

    const req = createReq({
      url: ROUTES.CONFIRM,
      headers: { authorization: `Bearer ${secret}` },
      body: JSON.stringify({
        token: "valid_token_value_12345",
        chatId: 123456,
        username: "anna_k",
      }),
    });
    const res = createRes();

    await handleInternalTelegramRequest(req, res);

    expect(confirmLink).toHaveBeenCalledWith({
      token: "valid_token_value_12345",
      chatId: 123456,
      username: "anna_k",
    });
    expect(parsedBody(res).data.linked).toBe(true);
  });

  it("rejects a pending link", async () => {
    rejectLink.mockResolvedValue({ rejected: true });

    const req = createReq({
      url: ROUTES.REJECT,
      headers: { authorization: `Bearer ${secret}` },
      body: JSON.stringify({ token: "valid_token_value_12345" }),
    });
    const res = createRes();

    await handleInternalTelegramRequest(req, res);

    expect(rejectLink).toHaveBeenCalledWith("valid_token_value_12345");
    expect(parsedBody(res)).toEqual({
      ok: true,
      data: { rejected: true },
    });
  });

  it("maps TelegramLinkError to the provided http status", async () => {
    const { TelegramLinkError } = require("../errors");
    previewLink.mockRejectedValue(
      new TelegramLinkError(
        ERROR_CODES.TELEGRAM_LINK_INVALID,
        "Invalid or expired Telegram link",
        { httpStatus: 404 }
      )
    );

    const req = createReq({
      url: ROUTES.PREVIEW,
      headers: { authorization: `Bearer ${secret}` },
      body: JSON.stringify({ token: "valid_token_value_12345" }),
    });
    const res = createRes();

    await handleInternalTelegramRequest(req, res);

    expect(res.writeHead.mock.calls[0][0]).toBe(404);
    expect(parsedBody(res).ok).toBe(false);
    expect(parsedBody(res).error.code).toBe(ERROR_CODES.TELEGRAM_LINK_INVALID);
  });

  it("rejects invalid json", async () => {
    const req = createReq({
      url: ROUTES.PREVIEW,
      headers: { authorization: `Bearer ${secret}` },
      body: "{not-json",
    });
    const res = createRes();

    await handleInternalTelegramRequest(req, res);

    expect(res.writeHead.mock.calls[0][0]).toBe(400);
    expect(parsedBody(res).error.code).toBe("INVALID_JSON");
  });

  it("returns 404 for unknown internal paths", async () => {
    const req = createReq({
      url: "/internal/telegram/unknown",
      headers: { authorization: `Bearer ${secret}` },
      body: "{}",
    });
    const res = createRes();

    await handleInternalTelegramRequest(req, res);

    expect(res.writeHead.mock.calls[0][0]).toBe(404);
  });
});
