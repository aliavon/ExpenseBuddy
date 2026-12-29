const { GraphQLError } = require("graphql");
const { FAMILY_ROLES, hasFamilyRole } = require("../../../auth/familyRole");
const { Family, Currency } = require("../../../database/schemas");
const { withValidationCurried, updateFamilySchema } = require("../validation");
const { withErrorHandlingCurried } = require("../error-handling");
const ERROR_CODES = require("../../../constants/errorCodes");

async function updateFamily(parent, args, context) {
  const { input } = args;

  try {
    if (!context.auth || !context.auth.user) {
      throw new GraphQLError("You must be logged in to update family", {
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
    }

    const user = context.auth.user;

    const family = await Family.findById(input.familyId);

    if (!family) {
      throw new GraphQLError("Family not found", {
        extensions: { code: ERROR_CODES.FAMILY_NOT_FOUND },
      });
    }

    if (!family.isActive) {
      throw new GraphQLError("Family is not active", {
        extensions: { code: ERROR_CODES.FAMILY_NOT_FOUND },
      });
    }

    if (!hasFamilyRole(user, family._id, FAMILY_ROLES.OWNER)) {
      throw new GraphQLError("Only family owner can update family settings", {
        extensions: { code: ERROR_CODES.UNAUTHENTICATED },
      });
    }

    if (input.currencyId) {
      const currency = await Currency.findById(input.currencyId);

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
    }

    const updateData = {};

    if (input.name !== undefined) updateData.name = input.name;
    if (input.description !== undefined)
      updateData.description = input.description;
    if (input.currencyId !== undefined) updateData.currency = input.currencyId;
    if (input.timezone !== undefined) updateData.timezone = input.timezone;

    const updatedFamily = await Family.findByIdAndUpdate(
      input.familyId,
      updateData,
      { new: true }
    );

    return updatedFamily;
  } catch (error) {
    if (error instanceof GraphQLError) {
      throw error;
    }

    throw new GraphQLError("Failed to update family", {
      extensions: { code: ERROR_CODES.INTERNAL_SERVER_ERROR },
    });
  }
}

const wrappedUpdateFamily = withErrorHandlingCurried({
  defaultErrorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
  defaultErrorMessage: "Failed to update family",
})(withValidationCurried(updateFamilySchema)(updateFamily));

module.exports = wrappedUpdateFamily;
module.exports.updateFamilyResolver = updateFamily;
