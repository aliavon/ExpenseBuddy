const mongoose = require("mongoose");
const modelNames = require("../modelNames");
const tenantScoped = require("../plugins/tenantScoped");

const incomeTypeSchema = new mongoose.Schema({
  familyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: modelNames.Family,
    required: true,
    index: true,
  },

  name: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    default: "",
  },
});

incomeTypeSchema.index({ familyId: 1, name: 1 }, { unique: true });

incomeTypeSchema.plugin(tenantScoped);

module.exports = mongoose.model(modelNames.IncomeType, incomeTypeSchema);
