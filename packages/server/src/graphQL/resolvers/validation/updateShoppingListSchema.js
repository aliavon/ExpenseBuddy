const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");

const updateShoppingListSchema = Joi.object({
  input: Joi.object({
    id: Joi.string().pattern(MONGO_ID_REGEXP).required().messages({
      "string.pattern.base": '"input.id" must be a valid ObjectId',
    }),
    name: Joi.string().trim().min(1).max(200).optional(),
    isArchived: Joi.boolean().optional(),
  })
    .or("name", "isArchived")
    .required()
    .messages({
      "object.missing": '"input" must include at least one of name, isArchived',
    }),
});

module.exports = updateShoppingListSchema;
