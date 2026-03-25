const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");
const {
  INVENTORY_MOVEMENT_REASON_VALUES,
} = require("../../../constants/inventoryEnums");

const adjustInventoryQuantityInputSchema = Joi.object({
  itemId: Joi.string().pattern(MONGO_ID_REGEXP).required().messages({
    "string.pattern.base": '"itemId" must be a valid ObjectId',
    "any.required": '"itemId" is required',
  }),
  delta: Joi.number().required().messages({
    "any.required": '"delta" is required',
  }),
  reason: Joi.string()
    .valid(...INVENTORY_MOVEMENT_REASON_VALUES)
    .required()
    .messages({
      "any.only": `"reason" must be one of [${INVENTORY_MOVEMENT_REASON_VALUES.join(
        ", "
      )}]`,
      "any.required": '"reason" is required',
    }),
  note: Joi.string().allow("").optional(),
});

const adjustInventoryQuantitySchema = Joi.object({
  input: adjustInventoryQuantityInputSchema.required(),
});

module.exports = adjustInventoryQuantitySchema;
