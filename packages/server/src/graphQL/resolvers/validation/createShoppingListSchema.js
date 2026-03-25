const Joi = require("joi");

const createShoppingListSchema = Joi.object({
  input: Joi.object({
    name: Joi.string().trim().min(1).max(200).required().messages({
      "any.required": '"input.name" is required',
      "string.min": '"input.name" must not be empty',
    }),
  })
    .required()
    .messages({ "any.required": '"input" is required' }),
});

module.exports = createShoppingListSchema;
