const mongoose = require("mongoose");
const modelNames = require("../modelNames");

const familySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    description: {
      type: String,
      default: "",
      maxlength: 500,
    },

    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    currency: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Currency",
      required: true,
    },

    timezone: {
      type: String,
      default: "UTC",
    },

    inviteCode: {
      type: String,
      unique: true,
      sparse: true,
    },
    inviteCodeExpires: {
      type: Date,
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

familySchema.index({ ownerId: 1 });
familySchema.index({ isActive: 1, createdAt: -1 });

familySchema.methods.isInviteCodeValid = function () {
  return (
    this.inviteCode &&
    this.inviteCodeExpires &&
    this.inviteCodeExpires > new Date() &&
    this.isActive
  );
};

module.exports = mongoose.model(modelNames.Family, familySchema);
