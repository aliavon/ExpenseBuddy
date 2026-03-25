const mongoose = require("mongoose");
const {
  SHOPPING_LIST_ITEM_PRIORITY_VALUES,
  SHOPPING_LIST_ITEM_SOURCE_VALUES,
  SHOPPING_LIST_ITEM_PRIORITY,
  SHOPPING_LIST_ITEM_SOURCE,
} = require("../../constants/inventoryEnums");
const modelNames = require("../modelNames");

const shoppingListItemSchema = new mongoose.Schema({
  shoppingListId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: modelNames.ShoppingList,
    required: true,
    index: true,
  },
  itemId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: modelNames.Item,
    default: null,
  },
  nameSnapshot: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true },
  unit: { type: String, required: true, trim: true },
  priority: {
    type: String,
    enum: SHOPPING_LIST_ITEM_PRIORITY_VALUES,
    default: SHOPPING_LIST_ITEM_PRIORITY.MEDIUM,
  },
  note: { type: String, default: "" },
  checked: { type: Boolean, default: false },
  source: {
    type: String,
    enum: SHOPPING_LIST_ITEM_SOURCE_VALUES,
    default: SHOPPING_LIST_ITEM_SOURCE.MANUAL,
  },
});

module.exports = mongoose.model(
  modelNames.ShoppingListItem,
  shoppingListItemSchema
);
