const composeResolvers = require("../composeResolvers");

const {
  addItemsSchema,
  addPurchasesSchema,
  deletePurchasesSchema,
  editItemsCategorySchema,
  updatePurchasesSchema,
  createCurrenciesSchema,
  updateCurrenciesSchema,
  deleteCurrenciesSchema,
  createIncomeTypesSchema,
  updateIncomeTypesSchema,
  deleteIncomeTypesSchema,
  createUserSchema,
  updateUserSchema,
  deleteUserSchema,
  createFamilyIncomesSchema,
  updateFamilyIncomesSchema,
  deleteFamilyIncomesSchema,
  upsertInventoryStockSchema,
  adjustInventoryQuantitySchema,
  createShoppingListSchema,
  updateShoppingListSchema,
  deleteShoppingListSchema,
  addShoppingListItemsSchema,
  updateShoppingListItemsSchema,
  deleteShoppingListItemsSchema,
  populateShoppingListFromLowStockSchema,
  applyPurchaseToInventorySchema,
  withValidationCurried,
} = require("../validation");

const {
  withErrorHandlingCurried,
  defaultHandlerArgs,
} = require("../error-handling");

const addPurchases = require("./addPurchases");
const updatePurchases = require("./updatePurchases");
const deletePurchases = require("./deletePurchases");
const addItems = require("./addItems");
const editItemsCategory = require("./editItemsCategory");
const createCurrencies = require("./createCurrencies");
const updateCurrencies = require("./updateCurrencies");
const deleteCurrencies = require("./deleteCurrencies");
const createIncomeTypes = require("./createIncomeTypes");
const updateIncomeTypes = require("./updateIncomeTypes");
const deleteIncomeTypes = require("./deleteIncomeTypes");
const createUser = require("./createUser");
const updateUser = require("./updateUser");
const deleteUser = require("./deleteUser");
const createFamilyIncomes = require("./createFamilyIncomes");
const updateFamilyIncomes = require("./updateFamilyIncomes");
const deleteFamilyIncomes = require("./deleteFamilyIncomes");
const upsertInventoryStock = require("./upsertInventoryStock");
const adjustInventoryQuantity = require("./adjustInventoryQuantity");
const createShoppingList = require("./createShoppingList");
const updateShoppingList = require("./updateShoppingList");
const deleteShoppingList = require("./deleteShoppingList");
const addShoppingListItems = require("./addShoppingListItems");
const updateShoppingListItems = require("./updateShoppingListItems");
const deleteShoppingListItems = require("./deleteShoppingListItems");
const populateShoppingListFromLowStock = require("./populateShoppingListFromLowStock");
const applyPurchaseToInventory = require("./applyPurchaseToInventory");

// Helper function to compose wrappers.
// Applies withValidationCurried first, then withErrorHandlingCurried.
const withCompose = (errorHandleArg, validationArg, resolver) =>
  composeResolvers(
    withErrorHandlingCurried(errorHandleArg),
    withValidationCurried(validationArg)
  )(resolver);

// Export mutation resolvers with validation and error handling wrappers applied
module.exports = {
  // Purchase mutations
  addPurchases: withCompose(
    defaultHandlerArgs.addPurchases,
    addPurchasesSchema,
    addPurchases
  ),
  updatePurchases: withCompose(
    defaultHandlerArgs.updatePurchases,
    updatePurchasesSchema,
    updatePurchases
  ),
  deletePurchases: withCompose(
    defaultHandlerArgs.deletePurchases,
    deletePurchasesSchema,
    deletePurchases
  ),

  // Item mutations
  addItems: withCompose(defaultHandlerArgs.addItems, addItemsSchema, addItems),
  editItemsCategory: withCompose(
    defaultHandlerArgs.editItemsCategory,
    editItemsCategorySchema,
    editItemsCategory
  ),

  // Currency mutations
  createCurrencies: withCompose(
    defaultHandlerArgs.createCurrencies,
    createCurrenciesSchema,
    createCurrencies
  ),
  updateCurrencies: withCompose(
    defaultHandlerArgs.updateCurrencies,
    updateCurrenciesSchema,
    updateCurrencies
  ),
  deleteCurrencies: withCompose(
    defaultHandlerArgs.deleteCurrencies,
    deleteCurrenciesSchema,
    deleteCurrencies
  ),

  // IncomeType mutations
  createIncomeTypes: withCompose(
    defaultHandlerArgs.createIncomeTypes,
    createIncomeTypesSchema,
    createIncomeTypes
  ),
  updateIncomeTypes: withCompose(
    defaultHandlerArgs.updateIncomeTypes,
    updateIncomeTypesSchema,
    updateIncomeTypes
  ),
  deleteIncomeTypes: withCompose(
    defaultHandlerArgs.deleteIncomeTypes,
    deleteIncomeTypesSchema,
    deleteIncomeTypes
  ),

  // User mutations
  createUser: withCompose(
    defaultHandlerArgs.createUser,
    createUserSchema,
    createUser
  ),
  updateUser: withCompose(
    defaultHandlerArgs.updateUser,
    updateUserSchema,
    updateUser
  ),
  deleteUser: withCompose(
    defaultHandlerArgs.deleteUser,
    deleteUserSchema,
    deleteUser
  ),

  // FamilyIncome mutations
  createFamilyIncomes: withCompose(
    defaultHandlerArgs.createFamilyIncomes,
    createFamilyIncomesSchema,
    createFamilyIncomes
  ),
  updateFamilyIncomes: withCompose(
    defaultHandlerArgs.updateFamilyIncomes,
    updateFamilyIncomesSchema,
    updateFamilyIncomes
  ),
  deleteFamilyIncomes: withCompose(
    defaultHandlerArgs.deleteFamilyIncomes,
    deleteFamilyIncomesSchema,
    deleteFamilyIncomes
  ),

  upsertInventoryStock: withCompose(
    defaultHandlerArgs.upsertInventoryStock,
    upsertInventoryStockSchema,
    upsertInventoryStock
  ),
  adjustInventoryQuantity: withCompose(
    defaultHandlerArgs.adjustInventoryQuantity,
    adjustInventoryQuantitySchema,
    adjustInventoryQuantity
  ),

  createShoppingList: withCompose(
    defaultHandlerArgs.createShoppingList,
    createShoppingListSchema,
    createShoppingList
  ),
  updateShoppingList: withCompose(
    defaultHandlerArgs.updateShoppingList,
    updateShoppingListSchema,
    updateShoppingList
  ),
  deleteShoppingList: withCompose(
    defaultHandlerArgs.deleteShoppingList,
    deleteShoppingListSchema,
    deleteShoppingList
  ),
  addShoppingListItems: withCompose(
    defaultHandlerArgs.addShoppingListItems,
    addShoppingListItemsSchema,
    addShoppingListItems
  ),
  updateShoppingListItems: withCompose(
    defaultHandlerArgs.updateShoppingListItems,
    updateShoppingListItemsSchema,
    updateShoppingListItems
  ),
  deleteShoppingListItems: withCompose(
    defaultHandlerArgs.deleteShoppingListItems,
    deleteShoppingListItemsSchema,
    deleteShoppingListItems
  ),
  populateShoppingListFromLowStock: withCompose(
    defaultHandlerArgs.populateShoppingListFromLowStock,
    populateShoppingListFromLowStockSchema,
    populateShoppingListFromLowStock
  ),

  applyPurchaseToInventory: withCompose(
    defaultHandlerArgs.applyPurchaseToInventory,
    applyPurchaseToInventorySchema,
    applyPurchaseToInventory
  ),
};
