const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");

const populateShoppingListFromLowStockSchema = Joi.object({
  input: Joi.object({
    shoppingListId: Joi.string().pattern(MONGO_ID_REGEXP).required().messages({
      "string.pattern.base": '"input.shoppingListId" must be a valid ObjectId',
    }),
    mergeExisting: Joi.boolean().optional(),
  })
    .required()
    .messages({ "any.required": '"input" is required' }),
});

module.exports = populateShoppingListFromLowStockSchema;
