const Joi = require("joi");

// matches the SDL: acceptFamilyInvitation(token: String!) takes the token as a top-level argument
const acceptFamilyInvitationSchema = Joi.object({
  token: Joi.string().trim().max(2048).required().messages({
    "string.base": '"token" must be a string',
    "string.empty": '"token" cannot be empty',
    "string.max": '"token" is too long',
    "any.required": '"token" is required',
  }),
});

module.exports = acceptFamilyInvitationSchema;
