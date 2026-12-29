const { GraphQLError } = require("graphql");
const { FAMILY_ROLES, joinedAs } = require("../../../auth/familyRole");
const {
  generateInviteCode,
  inviteCodeExpiry,
} = require("../../../utils/inviteCodeGenerator");
const { Family, Currency, User } = require("../../../database/schemas");
const { withValidationCurried, createFamilySchema } = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

// DEFAULT_CURRENCY_CODE names the currency; without it, or when it is missing, the first active
// currency by code is used
async function defaultCurrency() {
  const code = (process.env.DEFAULT_CURRENCY_CODE || "PLN").toUpperCase();
  return (
    (await Currency.findOne({ code, isActive: true })) ||
    (await Currency.findOne({ isActive: true }).sort({ code: 1 }))
  );
}

async function createFamily(parent, args, context) {
  const { input } = args;

  try {
    if (!context.auth || !context.auth.user) {
      throw new GraphQLError("You must be logged in to create a family", {
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
    }

    const user = context.auth.user;

    if (user.familyId) {
      throw new GraphQLError("You are already a member of a family", {
        extensions: { code: ERROR_CODES.VALIDATION_ERROR },
      });
    }

    const currency = input.currencyId
      ? await Currency.findById(input.currencyId)
      : await defaultCurrency();

    if (!currency) {
      throw new GraphQLError("Currency not found", {
        extensions: { code: ERROR_CODES.CURRENCY_NOT_FOUND },
      });
    }

    if (!currency.isActive) {
      throw new GraphQLError("Currency is not available", {
        extensions: { code: ERROR_CODES.CURRENCY_NOT_FOUND },
      });
    }

    const inviteCode = generateInviteCode();

    const familyData = {
      name: input.name,
      description: input.description,
      currency: currency._id,
      timezone: input.timezone || "UTC",
      ownerId: user._id,
      inviteCode,
      inviteCodeExpires: inviteCodeExpiry(),
      isActive: true,
    };

    const newFamily = await Family.create(familyData);

    await User.findByIdAndUpdate(
      user._id,
      joinedAs(newFamily._id, FAMILY_ROLES.OWNER),
      { new: true }
    );

    return newFamily;
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }

    throw new GraphQLError("Failed to create family", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

const wrappedCreateFamily = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
  defaultErrorMessage: "Failed to create family",
})(withValidationCurried(createFamilySchema)(createFamily));

module.exports = wrappedCreateFamily;
module.exports.createFamilyResolver = createFamily;
