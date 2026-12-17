const Joi = require("joi");

const paginationSchema = Joi.object({
  page: Joi.number().integer().min(1).required(),
  limit: Joi.number().integer().min(1).required(),
}).required();

module.exports = {
  paginationSchema,
};
