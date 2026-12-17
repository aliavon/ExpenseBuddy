const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");
const {
  SHOPPING_LIST_ITEM_PRIORITY_VALUES,
  SHOPPING_LIST_ITEM_SOURCE_VALUES,
} = require("../../../constants/inventoryEnums");

const addShoppingListItemRowSchema = Joi.object({
  shoppingListId: Joi.string().pattern(MONGO_ID_REGEXP).required(),
  itemId: Joi.string().pattern(MONGO_ID_REGEXP).optional(),
  nameSnapshot: Joi.string().trim().min(1).required(),
  quantity: Joi.number().required(),
  unit: Joi.string().trim().min(1).required(),
  priority: Joi.string()
    .valid(...SHOPPING_LIST_ITEM_PRIORITY_VALUES)
    .optional(),
  note: Joi.string().allow("").optional(),
  source: Joi.string()
    .valid(...SHOPPING_LIST_ITEM_SOURCE_VALUES)
    .optional(),
});

const addShoppingListItemsSchema = Joi.object({
  items: Joi.array().items(addShoppingListItemRowSchema).min(1).required(),
});

module.exports = addShoppingListItemsSchema;
