const mongoose = require("mongoose");
const modelNames = require("../modelNames");

const shoppingListSchema = new mongoose.Schema(
  {
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: modelNames.Family,
      required: false,
      default: null,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    createdByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: modelNames.User,
      required: false,
      default: null,
    },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model(modelNames.ShoppingList, shoppingListSchema);
