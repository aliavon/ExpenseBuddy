const logger = require("../logger");
const ERROR_CODES = require("../constants/errorCodes");
const { TelegramLinkError } = require("./errors");
const { authorizeInternalRequest } = require("./internalAuth");
const { previewLink, confirmLink, rejectLink } = require("./linkService");
const {
  getHome,
  getSummary,
  getIncome,
  getCategories,
  getItemsPage,
  getUnits,
  findOrCreateItem,
  createPurchase,
} = require("./botService");
const { INTERNAL_PATH_PREFIX, MAX_BODY_BYTES } = require("./constants");
const { validateBody } = require("./schemas");
const rateLimiter = require("../auth/rateLimiter");
const { clientAddress } = require("../server/security");

const ROUTES = {
  PREVIEW: `${INTERNAL_PATH_PREFIX}/link/preview`,
  CONFIRM: `${INTERNAL_PATH_PREFIX}/link/confirm`,
  REJECT: `${INTERNAL_PATH_PREFIX}/link/reject`,
  HOME: `${INTERNAL_PATH_PREFIX}/me/home`,
  SUMMARY: `${INTERNAL_PATH_PREFIX}/me/summary`,
  INCOME: `${INTERNAL_PATH_PREFIX}/me/income`,
  CATEGORIES: `${INTERNAL_PATH_PREFIX}/me/categories`,
  ITEMS: `${INTERNAL_PATH_PREFIX}/me/items`,
  UNITS: `${INTERNAL_PATH_PREFIX}/me/units`,
  CREATE_ITEM: `${INTERNAL_PATH_PREFIX}/me/create-item`,
  CREATE_PURCHASE: `${INTERNAL_PATH_PREFIX}/me/create-purchase`,
};

function isTelegramInternalPath(url) {
  if (!url) {
    return false;
  }
  const pathname = url.split("?")[0];
  return (
    pathname === INTERNAL_PATH_PREFIX ||
    pathname.startsWith(`${INTERNAL_PATH_PREFIX}/`)
  );
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function sendError(res, httpStatus, code, message) {
  sendJson(res, httpStatus, {
    ok: false,
    error: { code, message },
  });
}

// Failed secrets are counted per address; once an address is over the limit it is answered 429
// before its secret is even compared. The limiter lets everything through while Redis is down.
async function throttleFailedSecrets(req) {
  const who = { address: clientAddress({ req }) };
  try {
    await rateLimiter.assertNotLimited("telegramAuth", who);
  } catch (error) {
    if (error?.extensions?.code === ERROR_CODES.RATE_LIMITED) {
      throw new TelegramLinkError(
        ERROR_CODES.RATE_LIMITED,
        "Too many attempts",
        {
          httpStatus: 429,
          retryAfterSeconds: error.extensions.retryAfterSeconds,
        }
      );
    }
    throw error;
  }
  return who;
}

function readJsonBody(req, { maxBytes = MAX_BODY_BYTES } = {}) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let completed = false;

    const fail = (error) => {
      if (completed) {
        return;
      }
      completed = true;
      reject(error);
    };

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        const error = new TelegramLinkError(
          "PAYLOAD_TOO_LARGE",
          "Payload too large",
          { httpStatus: 413 }
        );
        req.destroy();
        fail(error);
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (completed) {
        return;
      }
      completed = true;
      if (size === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          reject(
            new TelegramLinkError("INVALID_JSON", "Invalid JSON", {
              httpStatus: 400,
            })
          );
          return;
        }
        resolve(parsed);
      } catch (error) {
        reject(
          new TelegramLinkError("INVALID_JSON", "Invalid JSON", {
            httpStatus: 400,
          })
        );
      }
    });

    req.on("error", fail);
  });
}

function routeKey(pathname) {
  return pathname.startsWith(`${INTERNAL_PATH_PREFIX}/`)
    ? pathname.slice(INTERNAL_PATH_PREFIX.length + 1)
    : null;
}

async function dispatch(pathname, rawBody) {
  const known = Object.values(ROUTES).includes(pathname);
  if (!known) {
    throw new TelegramLinkError(
      ERROR_CODES.TELEGRAM_LINK_INVALID,
      "Not found",
      { httpStatus: 404 }
    );
  }
  const checked = validateBody(routeKey(pathname), rawBody);
  if (!checked.ok) {
    throw new TelegramLinkError(ERROR_CODES.VALIDATION_ERROR, checked.message, {
      httpStatus: 400,
    });
  }
  const body = checked.value;
  switch (pathname) {
    case ROUTES.PREVIEW:
      return previewLink(body.token);
    case ROUTES.CONFIRM:
      return confirmLink({
        token: body.token,
        chatId: body.chatId,
        username: body.username,
      });
    case ROUTES.REJECT:
      return rejectLink(body.token);
    case ROUTES.HOME:
      return getHome(body);
    case ROUTES.SUMMARY:
      return getSummary(body);
    case ROUTES.INCOME:
      return getIncome(body);
    case ROUTES.CATEGORIES:
      return getCategories(body);
    case ROUTES.ITEMS:
      return getItemsPage(body);
    case ROUTES.UNITS:
      return getUnits(body);
    case ROUTES.CREATE_ITEM:
      return findOrCreateItem(body);
    case ROUTES.CREATE_PURCHASE:
      return createPurchase(body);
    default:
      throw new TelegramLinkError(
        ERROR_CODES.TELEGRAM_LINK_INVALID,
        "Not found",
        { httpStatus: 404 }
      );
  }
}

async function handleInternalTelegramRequest(req, res) {
  try {
    const pathname = (req.url || "").split("?")[0];

    if (req.method !== "POST") {
      sendError(res, 405, "METHOD_NOT_ALLOWED", "Method not allowed");
      return;
    }

    const who = await throttleFailedSecrets(req);
    const auth = authorizeInternalRequest(req.headers || {});
    if (!auth.ok) {
      if (auth.httpStatus === 401) {
        await rateLimiter.recordFailure("telegramAuth", who);
      }
      sendError(res, auth.httpStatus, auth.code, auth.message);
      return;
    }

    const body = await readJsonBody(req);
    const data = await dispatch(pathname, body);
    sendJson(res, 200, { ok: true, data });
  } catch (error) {
    if (error instanceof TelegramLinkError) {
      if (error.retryAfterSeconds) {
        res.setHeader?.("Retry-After", String(error.retryAfterSeconds));
      }
      sendError(res, error.httpStatus, error.code, error.message);
      return;
    }

    logger.error({ err: error }, "Internal Telegram handler failed");
    sendError(
      res,
      500,
      ERROR_CODES.INTERNAL_SERVER_ERROR,
      "Internal server error"
    );
  }
}

module.exports = {
  isTelegramInternalPath,
  handleInternalTelegramRequest,
  ROUTES,
};
