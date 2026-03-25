const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");
const {
  SHOPPING_LIST_ITEM_PRIORITY_VALUES,
} = require("../../../constants/inventoryEnums");

const updateShoppingListItemRowSchema = Joi.object({
  id: Joi.string().pattern(MONGO_ID_REGEXP).required(),
  quantity: Joi.number().optional(),
  unit: Joi.string().trim().min(1).optional(),
  priority: Joi.string()
    .valid(...SHOPPING_LIST_ITEM_PRIORITY_VALUES)
    .optional(),
  note: Joi.string().allow("").optional(),
  checked: Joi.boolean().optional(),
})
  .or("quantity", "unit", "priority", "note", "checked")
  .messages({
    "object.missing":
      "each update must include at least one of quantity, unit, priority, note, checked",
  });

const updateShoppingListItemsSchema = Joi.object({
  updates: Joi.array().items(updateShoppingListItemRowSchema).min(1).required(),
});

module.exports = updateShoppingListItemsSchema;
