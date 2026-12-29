const mongoose = require("mongoose");
const modelNames = require("../modelNames");
const tenantScoped = require("../plugins/tenantScoped");

const shoppingListSchema = new mongoose.Schema(
  {
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: modelNames.Family,
      required: true,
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

shoppingListSchema.plugin(tenantScoped);

module.exports = mongoose.model(modelNames.ShoppingList, shoppingListSchema);
