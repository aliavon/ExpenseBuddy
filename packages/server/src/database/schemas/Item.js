const mongoose = require("mongoose");
const modelNames = require("../modelNames");
const tenantScoped = require("../plugins/tenantScoped");

const itemSchema = new mongoose.Schema({
  familyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: modelNames.Family,
    required: true,
    index: true,
  },

  name: { type: String, required: true },
  category: { type: String, default: "" },
});

itemSchema.index({ familyId: 1, name: 1 }, { unique: true });

itemSchema.plugin(tenantScoped);

module.exports = mongoose.model(modelNames.Item, itemSchema);
