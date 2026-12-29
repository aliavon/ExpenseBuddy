const mongoose = require("mongoose");
const modelNames = require("../modelNames");
const tenantScoped = require("../plugins/tenantScoped");

const inventoryStockSchema = new mongoose.Schema(
  {
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: modelNames.Family,
      required: true,
      index: true,
    },
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: modelNames.Item,
      required: true,
    },
    currentQuantity: { type: Number, required: true, default: 0 },
    unit: { type: String, required: true, trim: true },
    minThreshold: { type: Number, required: true, default: 0 },
    lastAdjustedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: modelNames.User,
      required: false,
      default: null,
    },
  },
  { timestamps: true }
);

inventoryStockSchema.index({ familyId: 1, itemId: 1 }, { unique: true });
inventoryStockSchema.index({ familyId: 1, updatedAt: -1 });

inventoryStockSchema.plugin(tenantScoped);

module.exports = mongoose.model(
  modelNames.InventoryStock,
  inventoryStockSchema
);
