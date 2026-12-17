const mongoose = require("mongoose");
const modelNames = require("../modelNames");

const inventoryStockSchema = new mongoose.Schema(
  {
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: modelNames.Family,
      required: false,
      default: null,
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

module.exports = mongoose.model(
  modelNames.InventoryStock,
  inventoryStockSchema
);
