const crypto = require("crypto");

const INVITE_CODE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// 16 uppercase hex characters: the join and register validators accept exactly this shape.
function generateInviteCode() {
  return crypto.randomBytes(8).toString("hex").toUpperCase();
}

function inviteCodeExpiry(now = Date.now()) {
  return new Date(now + INVITE_CODE_TTL_MS);
}

module.exports = {
  generateInviteCode,
  inviteCodeExpiry,
  INVITE_CODE_TTL_MS,
};
