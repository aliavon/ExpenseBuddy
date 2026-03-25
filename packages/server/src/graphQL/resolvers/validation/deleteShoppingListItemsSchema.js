const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");

const deleteShoppingListItemsSchema = Joi.object({
  ids: Joi.array()
    .items(Joi.string().pattern(MONGO_ID_REGEXP))
    .min(1)
    .required(),
});

module.exports = deleteShoppingListItemsSchema;
