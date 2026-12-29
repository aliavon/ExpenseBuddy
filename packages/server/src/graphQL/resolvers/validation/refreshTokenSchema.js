const Joi = require("joi");

// matches the SDL: refreshToken(token: String); without it the cookie is used
const refreshTokenSchema = Joi.object({
  token: Joi.string().messages({
    "string.base": '"token" must be a string',
    "string.empty": '"token" cannot be empty',
  }),
});

module.exports = refreshTokenSchema;
