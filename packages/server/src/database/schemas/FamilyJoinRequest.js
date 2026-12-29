const mongoose = require("mongoose");

const familyJoinRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Family",
      required: true,
    },

    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "CANCELLED"],
      default: "PENDING",
      required: true,
    },

    message: {
      type: String,
      default: "",
    },

    requestedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    respondedAt: {
      type: Date,
      default: null,
    },

    responseMessage: {
      type: String,
      default: "",
    },

    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

familyJoinRequestSchema.index({ userId: 1, status: 1 });
familyJoinRequestSchema.index({ familyId: 1, status: 1 });
familyJoinRequestSchema.index({ ownerId: 1, status: 1 });

familyJoinRequestSchema.index(
  { userId: 1, familyId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: "PENDING" } }
);

const FamilyJoinRequest = mongoose.model(
  "FamilyJoinRequest",
  familyJoinRequestSchema
);

module.exports = FamilyJoinRequest;
