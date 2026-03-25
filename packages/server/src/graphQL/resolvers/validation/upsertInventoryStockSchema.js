const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");

const upsertInventoryStockInputSchema = Joi.object({
  itemId: Joi.string().pattern(MONGO_ID_REGEXP).required().messages({
    "string.pattern.base": '"itemId" must be a valid ObjectId',
    "any.required": '"itemId" is required',
  }),
  currentQuantity: Joi.number().optional(),
  unit: Joi.string().trim().min(1).required().messages({
    "any.required": '"unit" is required',
    "string.min": '"unit" must not be empty',
  }),
  minThreshold: Joi.number().required().messages({
    "any.required": '"minThreshold" is required',
  }),
});

const upsertInventoryStockSchema = Joi.object({
  input: upsertInventoryStockInputSchema.required(),
});

module.exports = upsertInventoryStockSchema;
