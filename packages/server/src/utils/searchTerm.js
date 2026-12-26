const { GraphQLError } = require("graphql");
const ERROR_CODES = require("../constants/errorCodes");

const MAX_SEARCH_TERM_LENGTH = 100;

const REGEX_SPECIALS = new Set(".*+?^${}()|[]" + String.fromCharCode(92));

function escapeRegex(text) {
  return Array.from(text, (ch) =>
    REGEX_SPECIALS.has(ch) ? String.fromCharCode(92) + ch : ch
  ).join("");
}

// Returns the term as a pattern that matches it literally. A term over the cap is rejected
// rather than truncated, so the caller never searches for something the user did not type.
function toLiteralPattern(term) {
  const text = String(term ?? "").trim();

  if (text.length > MAX_SEARCH_TERM_LENGTH) {
    throw new GraphQLError(
      `Search term cannot exceed ${MAX_SEARCH_TERM_LENGTH} characters`,
      { extensions: { code: ERROR_CODES.VALIDATION_ERROR } }
    );
  }

  return escapeRegex(text);
}

module.exports = { escapeRegex, toLiteralPattern, MAX_SEARCH_TERM_LENGTH };
