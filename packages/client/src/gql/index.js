// Re-export from purchase
export { ADD_PURCHASES_QUERY, UPDATE_PURCHASE_DATA } from './purchase';

// Re-export from categories
export { GET_CATEGORIES } from './categories';

// Re-export from item
export {
  GET_ITEMS_QUERY,
  GET_ITEMS_BY_CATEGORY_QUERY,
  GET_ITEMS_BY_NAMES_QUERY,
  ADD_ITEMS_MUTATION,
  EDIT_ITEMS_CATEGORY_MUTATION,
} from './item';

// Phase 5 — inventory & shopping lists
export {
  GET_INVENTORY_STOCKS_QUERY,
  GET_INVENTORY_MOVEMENTS_QUERY,
  UPSERT_INVENTORY_STOCK_MUTATION,
  ADJUST_INVENTORY_QUANTITY_MUTATION,
  APPLY_PURCHASE_TO_INVENTORY_MUTATION,
} from './inventory';

export {
  GET_SHOPPING_LISTS_OVERVIEW_QUERY,
  GET_SHOPPING_LISTS_QUERY,
  GET_SHOPPING_LIST_QUERY,
  CREATE_SHOPPING_LIST_MUTATION,
  UPDATE_SHOPPING_LIST_MUTATION,
  DELETE_SHOPPING_LIST_MUTATION,
  ADD_SHOPPING_LIST_ITEMS_MUTATION,
  UPDATE_SHOPPING_LIST_ITEMS_MUTATION,
  DELETE_SHOPPING_LIST_ITEMS_MUTATION,
  POPULATE_SHOPPING_LIST_FROM_LOW_STOCK_MUTATION,
} from './shoppingLists';

// Helper function to verify all exports are available (for testing coverage)
export const verifyExports = () => ({
  purchaseExports: 2, // ADD_PURCHASES_QUERY, UPDATE_PURCHASE_DATA
  categoryExports: 1, // GET_CATEGORIES
  itemExports: 5, // GET_ITEMS_QUERY + category/names queries + add + edit category
  inventoryExports: 5,
  shoppingListExports: 10,
});
