const Joi = require("joi");

// matches the SDL: joinFamilyByCode(inviteCode: String!) takes the code as a top-level argument
const joinFamilyByCodeSchema = Joi.object({
  inviteCode: Joi.string()
    .length(16)
    .pattern(/^[A-Z0-9]{16}$/)
    .required()
    .messages({
      "string.base": '"inviteCode" must be a string',
      "string.empty": '"inviteCode" cannot be empty',
      "string.length": '"inviteCode" must be exactly 16 characters long',
      "string.pattern.base":
        '"inviteCode" must be exactly 16 uppercase characters',
      "any.required": '"inviteCode" is required',
    }),
});

module.exports = joinFamilyByCodeSchema;
