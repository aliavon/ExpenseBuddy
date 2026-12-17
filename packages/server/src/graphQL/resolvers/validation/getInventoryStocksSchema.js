const Joi = require("joi");
const { MONGO_ID_REGEXP } = require("../../../constants");
const { SORT_ORDER_VALUES } = require("../../../constants/sortOrder");
const { paginationSchema } = require("./inventoryPaginationSort");

const INVENTORY_STOCK_SORT_FIELDS = [
  "updatedAt",
  "currentQuantity",
  "minThreshold",
  "unit",
];

const inventoryStockFiltersSchema = Joi.object({
  lowStockOnly: Joi.boolean().optional(),
  itemId: Joi.string().pattern(MONGO_ID_REGEXP).optional().messages({
    "string.pattern.base": '"itemId" must be a valid ObjectId',
  }),
  category: Joi.string().allow("").optional(),
}).optional();

const getInventoryStocksSchema = Joi.object({
  filters: inventoryStockFiltersSchema,
  pagination: paginationSchema,
  sort: Joi.object({
    sortBy: Joi.string()
      .valid(...INVENTORY_STOCK_SORT_FIELDS)
      .optional()
      .messages({
        "any.only": `"sortBy" must be one of [${INVENTORY_STOCK_SORT_FIELDS.join(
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

module.exports = getInventoryStocksSchema;
