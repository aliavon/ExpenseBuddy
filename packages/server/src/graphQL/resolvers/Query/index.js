const composeResolvers = require("../composeResolvers");

const {
  getItemsSchema,
  getPurchasesSchema,
  getPurchasesCategorySuggestionSchema,
  getFamilyIncomeRecordsSchema,
  getUsersSchema,
  getInventoryStocksSchema,
  getInventoryMovementsSchema,
  getShoppingListSchema,
  withValidationCurried,
} = require("../validation");

const {
  withErrorHandling,
  withErrorHandlingCurried,
  defaultHandlerArgs,
} = require("../error-handling");

const getPurchases = require("./getPurchases");
const getCategories = require("./getCategories");
const getUnits = require("./getUnits");
const getPurchasesCategorySuggestion = require("./getPurchasesCategorySuggestion");
const getItems = require("./getItems");
const getFamilyIncomePeriodicityOptions = require("./getFamilyIncomePeriodicityOptions");
const getFamilyIncomeRecords = require("./getFamilyIncomeRecords");
const getIncomeStatistics = require("./getIncomeStatistics");
const getIncomeByType = require("./getIncomeByType");
const getIncomeByContributor = require("./getIncomeByContributor");
const getIncomeTrends = require("./getIncomeTrends");
const getCurrencies = require("./getCurrencies");
const getIncomeTypes = require("./getIncomeTypes");
const getUsers = require("./getUsers");
const searchFamilies = require("./searchFamilies");
const myJoinRequests = require("./myJoinRequests");
const incomingJoinRequests = require("./incomingJoinRequests");
const familyMembers = require("./familyMembers");
const getInventoryStocks = require("./getInventoryStocks");
const getInventoryMovements = require("./getInventoryMovements");
const getShoppingLists = require("./getShoppingLists");
const getShoppingList = require("./getShoppingList");

// Helper function to compose both validation and error handling wrappers.
// It applies withValidationCurried first, then withErrorHandlingCurried.
const withCompose = (errorHandleArg, validationArg, resolver) =>
  composeResolvers(
    withErrorHandlingCurried(errorHandleArg),
    withValidationCurried(validationArg)
  )(resolver);

// Purchase-related queries
const purchasesResolvers = {
  getPurchases: withCompose(
    defaultHandlerArgs.getPurchases,
    getPurchasesSchema,
    getPurchases
  ),
  getPurchasesCategorySuggestion: withCompose(
    defaultHandlerArgs.getPurchasesCategorySuggestion,
    getPurchasesCategorySuggestionSchema,
    getPurchasesCategorySuggestion
  ),
};

// Item-related queries
const itemsResolvers = {
  getItems: withCompose(defaultHandlerArgs.getItems, getItemsSchema, getItems),
  getCategories: withErrorHandling(
    getCategories,
    defaultHandlerArgs.getCategories
  ),
  getUnits: withErrorHandling(getUnits, defaultHandlerArgs.getUnits),
};

// FamilyIncome-related queries
const familyIncomeResolvers = {
  getFamilyIncomePeriodicityOptions: getFamilyIncomePeriodicityOptions, // No validation/error handling needed
  getFamilyIncomeRecords: withCompose(
    defaultHandlerArgs.getFamilyIncomeRecords,
    getFamilyIncomeRecordsSchema,
    getFamilyIncomeRecords
  ),
  getIncomeStatistics: getIncomeStatistics, // Already wrapped in resolver file
  getIncomeByType: getIncomeByType, // Already wrapped in resolver file
  getIncomeByContributor: getIncomeByContributor, // Already wrapped in resolver file
  getIncomeTrends: getIncomeTrends, // Already wrapped in resolver file
};

// Currency-related queries
const currencyResolvers = {
  getCurrencies: withErrorHandling(
    getCurrencies,
    defaultHandlerArgs.getCurrencies
  ),
};

// IncomeType-related queries
const incomeTypeResolvers = {
  getIncomeTypes: withErrorHandling(
    getIncomeTypes,
    defaultHandlerArgs.getIncomeTypes
  ),
};

// User-related queries
const userResolvers = {
  getUsers: withCompose(defaultHandlerArgs.getUsers, getUsersSchema, getUsers),
};

// Family-related queries
const familyResolvers = {
  searchFamilies: withErrorHandling(searchFamilies, {
    defaultErrorCode: "SEARCH_FAMILIES_FAILED",
    defaultErrorMessage: "Failed to search families",
  }),
  myJoinRequests: withErrorHandling(myJoinRequests, {
    defaultErrorCode: "GET_FAMILY_REQUESTS_FAILED",
    defaultErrorMessage: "Failed to fetch family join requests",
  }),
  incomingJoinRequests: withErrorHandling(incomingJoinRequests, {
    defaultErrorCode: "GET_FAMILY_REQUESTS_FAILED",
    defaultErrorMessage: "Failed to fetch incoming family join requests",
  }),
  familyMembers: withErrorHandling(familyMembers, {
    defaultErrorCode: "GET_FAMILY_MEMBERS_FAILED",
    defaultErrorMessage: "Failed to fetch family members",
  }),
};

const inventoryResolvers = {
  getInventoryStocks: withCompose(
    defaultHandlerArgs.getInventoryStocks,
    getInventoryStocksSchema,
    getInventoryStocks
  ),
  getInventoryMovements: withCompose(
    defaultHandlerArgs.getInventoryMovements,
    getInventoryMovementsSchema,
    getInventoryMovements
  ),
};

const shoppingListResolvers = {
  getShoppingLists: withErrorHandling(
    getShoppingLists,
    defaultHandlerArgs.getShoppingLists
  ),
  getShoppingList: withCompose(
    defaultHandlerArgs.getShoppingList,
    getShoppingListSchema,
    getShoppingList
  ),
};

// Export all grouped Query resolvers
module.exports = {
  ...purchasesResolvers,
  ...itemsResolvers,
  ...familyIncomeResolvers,
  ...currencyResolvers,
  ...incomeTypeResolvers,
  ...userResolvers,
  ...familyResolvers,
  ...inventoryResolvers,
  ...shoppingListResolvers,
};
