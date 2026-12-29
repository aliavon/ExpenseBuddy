const mongoose = require("mongoose");
const {
  INVENTORY_MOVEMENT_REASON_VALUES,
} = require("../../constants/inventoryEnums");
const modelNames = require("../modelNames");
const tenantScoped = require("../plugins/tenantScoped");

const inventoryMovementSchema = new mongoose.Schema({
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
    index: true,
  },
  delta: { type: Number, required: true },
  resultingQuantity: { type: Number, default: null },
  reason: {
    type: String,
    required: true,
    enum: INVENTORY_MOVEMENT_REASON_VALUES,
  },
  purchaseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: modelNames.Purchase,
    required: false,
  },
  shoppingListId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: modelNames.ShoppingList,
    required: false,
  },
  shoppingListItemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: modelNames.ShoppingListItem,
    required: false,
  },
  createdByUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: modelNames.User,
    required: false,
    default: null,
  },
  note: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: true },
});

inventoryMovementSchema.index({ familyId: 1, createdAt: -1 });
inventoryMovementSchema.index({ familyId: 1, itemId: 1, createdAt: -1 });
inventoryMovementSchema.index(
  { purchaseId: 1, reason: 1 },
  {
    unique: true,
    partialFilterExpression: { purchaseId: { $type: "objectId" } },
  }
);

inventoryMovementSchema.plugin(tenantScoped);

module.exports = mongoose.model(
  modelNames.InventoryMovement,
  inventoryMovementSchema
);
