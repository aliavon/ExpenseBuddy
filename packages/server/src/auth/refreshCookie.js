const jwt = require("jsonwebtoken");
const { trustsProxy, getCookieSecure } = require("../config");

const COOKIE_NAME = "refresh_token";
// Only GraphQL requests carry it, so no other path of the site ever sees the token.
const COOKIE_PATH = "/graphql";

// Set-Cookie headers a resolver asked for, by request: the plugin below writes them onto the
// response once the operation has run.
const pending = new WeakMap();

function queue(context, header) {
  const request = context?.request;
  if (!request || typeof request !== "object") {
    return false;
  }
  if (!pending.has(request)) {
    pending.set(request, []);
  }
  pending.get(request).push(header);
  return true;
}

function headerOf(request, name) {
  const headers = request?.headers;
  if (!headers) return undefined;
  return typeof headers.get === "function" ? headers.get(name) : headers[name];
}

function readCookie(request, name) {
  const raw = headerOf(request, "cookie");
  if (typeof raw !== "string") return null;
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) {
      const value = part.slice(index + 1).trim();
      try {
        return decodeURIComponent(value) || null;
      } catch (error) {
        return null;
      }
    }
  }
  return null;
}

// Secure is dropped only for a plain-HTTP origin (local development): a browser refuses to store
// a Secure cookie that arrives over HTTP, which would make login silently fail. COOKIE_SECURE
// forces either value.
function isSecure(request) {
  const forced = getCookieSecure();
  if (forced !== null) return forced;
  if (
    trustsProxy() &&
    /https/i.test(headerOf(request, "x-forwarded-proto") || "")
  ) {
    return true;
  }
  return /^https:/i.test(request?.url || "");
}

function serialize(value, { maxAgeSeconds, secure }) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    `Path=${COOKIE_PATH}`,
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function readRefreshToken(context) {
  return readCookie(context?.request, COOKIE_NAME);
}

// Returns whether the cookie was queued; without a request (a resolver called outside the
// server) there is nowhere to set it and the caller keeps handing the token out in the body.
function setRefreshCookie(context, token) {
  const exp = jwt.decode(token)?.exp;
  const maxAgeSeconds = exp ? exp - Date.now() / 1000 : 0;
  return queue(
    context,
    serialize(token, { maxAgeSeconds, secure: isSecure(context?.request) })
  );
}

function clearRefreshCookie(context) {
  return queue(
    context,
    serialize("", { maxAgeSeconds: 0, secure: isSecure(context?.request) })
  );
}

function useRefreshCookie() {
  return {
    onResponse({ request, response }) {
      const headers = pending.get(request);
      if (!headers) return;
      pending.delete(request);
      for (const header of headers) {
        response.headers.append("Set-Cookie", header);
      }
    },
  };
}

module.exports = {
  COOKIE_NAME,
  COOKIE_PATH,
  readRefreshToken,
  setRefreshCookie,
  clearRefreshCookie,
  useRefreshCookie,
};
