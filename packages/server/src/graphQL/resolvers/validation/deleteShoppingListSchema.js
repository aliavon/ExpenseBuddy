const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");

const deleteShoppingListSchema = Joi.object({
  id: Joi.string().pattern(MONGO_ID_REGEXP).required().messages({
    "string.pattern.base": '"id" must be a valid ObjectId',
  }),
});

module.exports = deleteShoppingListSchema;
