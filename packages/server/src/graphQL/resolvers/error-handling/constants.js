const ERROR_CODES = require("../../../constants/errorCodes");

module.exports = {
  getPurchases: {
    defaultErrorCode: ERROR_CODES.GET_PURCHASES_ERROR,
    defaultErrorMessage:
      "Failed to retrieve purchases. Please try again later.",
  },
  getCategories: {
    defaultErrorCode: ERROR_CODES.GET_CATEGORIES_ERROR,
    defaultErrorMessage:
      "Failed to retrieve categories. Please try again later.",
  },
  getCurrencies: {
    defaultErrorCode: ERROR_CODES.GET_CURRENCIES_ERROR,
    defaultErrorMessage:
      "Failed to retrieve currencies. Please try again later.",
  },
  getFamilyIncomeRecords: {
    defaultErrorCode: ERROR_CODES.GET_FAMILY_INCOME_ERROR,
    defaultErrorMessage:
      "Failed to retrieve family income records. Please try again later.",
  },
  getIncomeTypes: {
    defaultErrorCode: ERROR_CODES.GET_INCOME_TYPES_ERROR,
    defaultErrorMessage:
      "Failed to retrieve income types. Please try again later.",
  },
  createCurrencies: {
    defaultErrorCode: ERROR_CODES.ADD_CURRENCIES_ERROR,
    defaultErrorMessage: "Failed to add currencies. Please try again later.",
  },
  updateCurrencies: {
    defaultErrorCode: ERROR_CODES.UPDATE_CURRENCIES_ERROR,
    defaultErrorMessage: "Failed to update currencies. Please try again later.",
  },
  deleteCurrencies: {
    defaultErrorCode: ERROR_CODES.DELETE_CURRENCIES_ERROR,
    defaultErrorMessage: "Failed to delete currencies. Please try again later.",
  },
  createIncomeTypes: {
    defaultErrorCode: ERROR_CODES.ADD_INCOME_TYPE_ERROR,
    defaultErrorMessage: "Failed to add income types. Please try again later.",
  },
  updateIncomeTypes: {
    defaultErrorCode: ERROR_CODES.UPDATE_INCOME_TYPE_ERROR,
    defaultErrorMessage:
      "Failed to update income types. Please try again later.",
  },
  deleteIncomeTypes: {
    defaultErrorCode: ERROR_CODES.DELETE_INCOME_TYPE_ERROR,
    defaultErrorMessage:
      "Failed to delete income types. Please try again later.",
  },
  getPurchasesCategorySuggestion: {
    defaultErrorCode: ERROR_CODES.GET_PURCHASES_CATEGORY_SUGGESTION_ERROR,
    defaultErrorMessage:
      "Failed to retrieve purchases category suggestion. Please try again later.",
  },
  getItems: {
    defaultErrorCode: ERROR_CODES.GET_ITEMS_ERROR,
    defaultErrorMessage: "Failed to retrieve items. Please try again later.",
  },
  getUnits: {
    defaultErrorCode: ERROR_CODES.GET_UNITS_ERROR,
    defaultErrorMessage: "Failed to retrieve units. Please try again later.",
  },
  addPurchases: {
    defaultErrorCode: ERROR_CODES.ADD_PURCHASES_ERROR,
    defaultErrorMessage: "Failed to add purchases. Please try again later.",
  },
  updatePurchases: {
    defaultErrorCode: ERROR_CODES.UPDATE_PURCHASES_ERROR,
    defaultErrorMessage: "Failed to update purchases. Please try again later.",
  },
  deletePurchases: {
    defaultErrorCode: ERROR_CODES.DELETE_PURCHASES_ERROR,
    defaultErrorMessage: "Failed to delete purchases. Please try again later.",
  },
  addItems: {
    defaultErrorCode: ERROR_CODES.ADD_ITEMS_ERROR,
    defaultErrorMessage: "Failed to add items. Please try again later.",
  },
  editItemsCategory: {
    defaultErrorCode: ERROR_CODES.EDIT_ITEMS_CATEGORY_ERROR,
    defaultErrorMessage:
      "Failed to update items category. Please try again later.",
  },
  getUsers: {
    defaultErrorCode: ERROR_CODES.GET_USERS_ERROR,
    defaultErrorMessage: "Failed to retrieve users. Please try again later.",
  },
  createUser: {
    defaultErrorCode: ERROR_CODES.ADD_USER_ERROR,
    defaultErrorMessage: "Failed to create user. Please try again later.",
  },
  updateUser: {
    defaultErrorCode: ERROR_CODES.UPDATE_USER_ERROR,
    defaultErrorMessage: "Failed to update user. Please try again later.",
  },
  deleteUser: {
    defaultErrorCode: ERROR_CODES.DELETE_USER_ERROR,
    defaultErrorMessage: "Failed to delete user. Please try again later.",
  },
  createFamilyIncomes: {
    defaultErrorCode: ERROR_CODES.ADD_FAMILY_INCOME_ERROR,
    defaultErrorMessage:
      "Failed to add family income records. Please try again later.",
  },
  updateFamilyIncomes: {
    defaultErrorCode: ERROR_CODES.UPDATE_FAMILY_INCOME_ERROR,
    defaultErrorMessage:
      "Failed to update family income records. Please try again later.",
  },
  deleteFamilyIncomes: {
    defaultErrorCode: ERROR_CODES.DELETE_FAMILY_INCOME_ERROR,
    defaultErrorMessage:
      "Failed to delete family income records. Please try again later.",
  },

  getInventoryStocks: {
    defaultErrorCode: ERROR_CODES.GET_INVENTORY_STOCKS_ERROR,
    defaultErrorMessage:
      "Failed to retrieve inventory stocks. Please try again later.",
  },
  getInventoryMovements: {
    defaultErrorCode: ERROR_CODES.GET_INVENTORY_MOVEMENTS_ERROR,
    defaultErrorMessage:
      "Failed to retrieve inventory movements. Please try again later.",
  },
  upsertInventoryStock: {
    defaultErrorCode: ERROR_CODES.UPSERT_INVENTORY_STOCK_ERROR,
    defaultErrorMessage:
      "Failed to update inventory stock. Please try again later.",
  },
  adjustInventoryQuantity: {
    defaultErrorCode: ERROR_CODES.ADJUST_INVENTORY_QUANTITY_ERROR,
    defaultErrorMessage:
      "Failed to adjust inventory quantity. Please try again later.",
  },

  getShoppingLists: {
    defaultErrorCode: ERROR_CODES.GET_SHOPPING_LISTS_ERROR,
    defaultErrorMessage:
      "Failed to retrieve shopping lists. Please try again later.",
  },
  getShoppingList: {
    defaultErrorCode: ERROR_CODES.GET_SHOPPING_LIST_ERROR,
    defaultErrorMessage:
      "Failed to retrieve shopping list. Please try again later.",
  },
  createShoppingList: {
    defaultErrorCode: ERROR_CODES.CREATE_SHOPPING_LIST_ERROR,
    defaultErrorMessage:
      "Failed to create shopping list. Please try again later.",
  },
  updateShoppingList: {
    defaultErrorCode: ERROR_CODES.UPDATE_SHOPPING_LIST_ERROR,
    defaultErrorMessage:
      "Failed to update shopping list. Please try again later.",
  },
  deleteShoppingList: {
    defaultErrorCode: ERROR_CODES.DELETE_SHOPPING_LIST_ERROR,
    defaultErrorMessage:
      "Failed to delete shopping list. Please try again later.",
  },
  addShoppingListItems: {
    defaultErrorCode: ERROR_CODES.ADD_SHOPPING_LIST_ITEMS_ERROR,
    defaultErrorMessage:
      "Failed to add shopping list items. Please try again later.",
  },
  updateShoppingListItems: {
    defaultErrorCode: ERROR_CODES.UPDATE_SHOPPING_LIST_ITEMS_ERROR,
    defaultErrorMessage:
      "Failed to update shopping list items. Please try again later.",
  },
  deleteShoppingListItems: {
    defaultErrorCode: ERROR_CODES.DELETE_SHOPPING_LIST_ITEMS_ERROR,
    defaultErrorMessage:
      "Failed to delete shopping list items. Please try again later.",
  },
  populateShoppingListFromLowStock: {
    defaultErrorCode: ERROR_CODES.POPULATE_SHOPPING_LIST_FROM_LOW_STOCK_ERROR,
    defaultErrorMessage:
      "Failed to populate shopping list from low stock. Please try again later.",
  },

  applyPurchaseToInventory: {
    defaultErrorCode: ERROR_CODES.APPLY_PURCHASE_TO_INVENTORY_ERROR,
    defaultErrorMessage:
      "Failed to apply purchase to inventory. Please try again later.",
  },
};
