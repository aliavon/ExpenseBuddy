const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const modelNames = require("../modelNames");

const userSchema = new mongoose.Schema(
  {
    // Basic info
    firstName: {
      type: String,
      required: true,
    },
    middleName: {
      type: String,
      default: "",
    },
    lastName: {
      type: String,
      required: true,
    },

    // Authentication fields
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      index: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false, // Don't include in queries by default
    },

    // Email verification
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationToken: {
      type: String,
      select: false,
    },
    emailVerificationExpires: {
      type: Date,
      select: false,
    },

    // Bumped when every session of the user must end (password reset); tokens
    // carry the value they were issued under, a missing value counts as 0
    tokenVersion: {
      type: Number,
      default: 0,
    },

    // Set by the legacy migration: the stored password is random and nobody knows it, so the
    // account can only be used after a password reset
    mustResetPassword: {
      type: Boolean,
      default: false,
    },

    // Password reset
    passwordResetToken: {
      type: String,
      select: false,
    },
    passwordResetExpires: {
      type: Date,
      select: false,
    },

    // Family relationship (optional at creation to avoid circular dependency)
    familyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Family",
      required: false,
      default: null,
    },
    roleInFamily: {
      type: String,
      enum: ["OWNER", "ADMIN", "MEMBER"],
      default: "MEMBER",
    },

    // Preferred UI language; documents created before this field read as "en"
    language: {
      type: String,
      enum: ["en", "pl"],
      default: "en",
    },

    // Status fields
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },

    // Telegram identity (chatId is the stable id; username is display-only)
    telegramChatId: {
      type: String,
      unique: true,
      sparse: true,
    },
    telegramUsername: {
      type: String,
    },
    telegramLinkedAt: {
      type: Date,
    },

    // Legacy field (renamed from isVerified)
    isVerified: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Compound indexes for better query performance
userSchema.index({ email: 1, familyId: 1 });
userSchema.index({ familyId: 1, roleInFamily: 1 });

// Password hashing middleware
userSchema.pre("save", async function (next) {
  // Only hash if password is modified or new
  if (!this.isModified("password")) return next();

  try {
    const saltRounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
    this.password = await bcrypt.hash(this.password, saltRounds);
    next();
  } catch (error) {
    next(error);
  }
});

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

// Update queries skip pre("save"). A value that already is a bcrypt hash (the reset and change
// password flows write one) is kept, anything else is hashed. bulkWrite and replace
// operations bypass these hooks.
async function hashPasswordInUpdate(next) {
  try {
    const update = this.getUpdate();
    if (!update || Array.isArray(update)) return next();

    const saltRounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
    for (const target of [update, update.$set, update.$setOnInsert]) {
      if (
        target &&
        typeof target.password === "string" &&
        !BCRYPT_HASH.test(target.password)
      ) {
        target.password = await bcrypt.hash(target.password, saltRounds);
      }
    }
    next();
  } catch (error) {
    next(error);
  }
}

userSchema.pre(
  ["findOneAndUpdate", "updateOne", "updateMany"],
  hashPasswordInUpdate
);

// Method to compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Method to exclude sensitive fields from JSON response
userSchema.methods.toJSON = function () {
  const userObject = this.toObject();
  delete userObject.password;
  delete userObject.passwordResetToken;
  delete userObject.passwordResetExpires;
  delete userObject.emailVerificationToken;
  delete userObject.emailVerificationExpires;
  return userObject;
};

module.exports = mongoose.model(modelNames.User, userSchema);
