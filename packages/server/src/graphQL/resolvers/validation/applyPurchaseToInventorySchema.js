const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");

const applyPurchaseToInventorySchema = Joi.object({
  purchaseId: Joi.string().pattern(MONGO_ID_REGEXP).required().messages({
    "string.pattern.base": '"purchaseId" must be a valid ObjectId',
    "any.required": '"purchaseId" is required',
  }),
});

module.exports = applyPurchaseToInventorySchema;
