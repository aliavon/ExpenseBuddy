const Joi = require("joi");
const { TOKEN_PATTERN, CHAT_ID_PATTERN } = require("./constants");

const MAX_PAGE = 10000;
const MAX_AMOUNT = 1e9;

// Joi coerces "12" to 12 unless told not to; the bot sends real JSON types, so a string where a
// number belongs is a bad request. A number that JSON carries as 1e999 reaches here as Infinity
// and Joi's number() refuses it.
const OPTIONS = { convert: false, abortEarly: false, stripUnknown: true };

const chatId = Joi.alternatives()
  .try(Joi.number().integer(), Joi.string().pattern(CHAT_ID_PATTERN))
  .required();

const token = Joi.string().pattern(TOKEN_PATTERN).required();
const page = Joi.number().integer().min(0).max(MAX_PAGE).default(0);
// the services trim; here only emptiness and size are checked
const text = (max) => Joi.string().pattern(/\S/).max(max).required();

// A real calendar day: 2026-02-31 matches the shape but rolls into March if it is passed on.
const isoDate = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .custom((value, helpers) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== value
    ) {
      return helpers.error("any.invalid");
    }
    return value;
  }, "calendar date")
  .required();

const chatOnly = Joi.object({ chatId });

const SCHEMAS = {
  "link/preview": Joi.object({ token }),
  "link/confirm": Joi.object({
    token,
    chatId,
    username: Joi.string().max(64).allow("", null),
  }),
  "link/reject": Joi.object({ token }),
  "me/home": chatOnly,
  "me/summary": chatOnly,
  "me/income": chatOnly,
  "me/categories": Joi.object({ chatId, page }),
  "me/items": Joi.object({ chatId, category: text(100), page }),
  "me/units": chatOnly,
  "me/create-item": Joi.object({
    chatId,
    name: text(200),
    category: text(100),
  }),
  "me/create-purchase": Joi.object({
    chatId,
    itemId: Joi.string()
      .pattern(/^[a-fA-F0-9]{24}$/)
      .required(),
    quantity: Joi.number().greater(0).max(MAX_AMOUNT).required(),
    unit: text(20),
    price: Joi.number().greater(0).max(MAX_AMOUNT).required(),
    date: isoDate,
    note: Joi.string().max(500).allow("").default(""),
  }),
};

// The cleaned body (unknown keys dropped, defaults applied), or the reason it is refused
function validateBody(routeKey, body) {
  const schema = SCHEMAS[routeKey];
  const { value, error } = schema.validate(body, OPTIONS);
  if (error) {
    return {
      ok: false,
      message: `Invalid request: ${error.details
        .map((d) => d.message)
        .join("; ")}`,
    };
  }
  return { ok: true, value };
}

module.exports = { SCHEMAS, validateBody };
