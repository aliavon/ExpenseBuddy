const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");
const { SORT_ORDER_VALUES } = require("../../../constants/sortOrder");
const { paginationSchema } = require("./inventoryPaginationSort");

const INVENTORY_MOVEMENT_SORT_FIELDS = ["createdAt", "delta"];

const inventoryMovementsFiltersSchema = Joi.object({
  itemId: Joi.string().pattern(MONGO_ID_REGEXP).optional().messages({
    "string.pattern.base": '"itemId" must be a valid ObjectId',
  }),
  dateFrom: Joi.string().isoDate().optional().messages({
    "string.isoDate": '"dateFrom" must be a valid ISO date',
  }),
  dateTo: Joi.string().isoDate().optional().messages({
    "string.isoDate": '"dateTo" must be a valid ISO date',
  }),
}).optional();

const getInventoryMovementsSchema = Joi.object({
  filters: inventoryMovementsFiltersSchema,
  pagination: paginationSchema,
  sort: Joi.object({
    sortBy: Joi.string()
      .valid(...INVENTORY_MOVEMENT_SORT_FIELDS)
      .optional()
      .messages({
        "any.only": `"sortBy" must be one of [${INVENTORY_MOVEMENT_SORT_FIELDS.join(
          ", "
        )}]`,
      }),
    sortOrder: Joi.string()
      .valid(...SORT_ORDER_VALUES)
      .optional(),
  }).optional(),
}).messages({
  "object.base": "Input must be an object",
});

module.exports = getInventoryMovementsSchema;
