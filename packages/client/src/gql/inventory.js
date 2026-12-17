import { gql } from '@apollo/client';

export const GET_INVENTORY_STOCKS_QUERY = gql`
  query GetInventoryStocks(
    $filters: InventoryStockFiltersInput
    $pagination: PaginationInput!
    $sort: SortInput
  ) {
    getInventoryStocks(
      filters: $filters
      pagination: $pagination
      sort: $sort
    ) {
      items {
        id
        currentQuantity
        unit
        minThreshold
        isLowStock
        familyId
        updatedAt
        item {
          id
          name
          category
          familyId
        }
        lastAdjustedBy {
          id
          firstName
          lastName
          fullName
          middleName
          email
          isEmailVerified
          isVerified
          isActive
          familyId
          roleInFamily
          lastLoginAt
          createdAt
          updatedAt
        }
      }
      pagination {
        currentPage
        nextPage
        totalPages
        totalCount
      }
    }
  }
`;

export const GET_INVENTORY_MOVEMENTS_QUERY = gql`
  query GetInventoryMovements(
    $filters: InventoryMovementsFiltersInput
    $pagination: PaginationInput!
    $sort: SortInput
  ) {
    getInventoryMovements(
      filters: $filters
      pagination: $pagination
      sort: $sort
    ) {
      items {
        id
        delta
        resultingQuantity
        reason
        note
        createdAt
        item {
          id
          name
          category
          familyId
        }
        purchase {
          id
          quantity
          unit
          price
          discount
          date
          note
          familyId
          item {
            id
            name
            category
            familyId
          }
        }
        shoppingList {
          id
          name
          familyId
          isArchived
          updatedAt
          createdBy {
            id
            firstName
            lastName
            fullName
            middleName
            email
            isEmailVerified
            isVerified
            isActive
            familyId
            roleInFamily
            lastLoginAt
            createdAt
            updatedAt
          }
        }
        createdBy {
          id
          firstName
          lastName
          fullName
          middleName
          email
          isEmailVerified
          isVerified
          isActive
          familyId
          roleInFamily
          lastLoginAt
          createdAt
          updatedAt
        }
      }
      pagination {
        currentPage
        nextPage
        totalPages
        totalCount
      }
    }
  }
`;

export const UPSERT_INVENTORY_STOCK_MUTATION = gql`
  mutation UpsertInventoryStock($input: UpsertInventoryStockInput!) {
    upsertInventoryStock(input: $input) {
      id
      currentQuantity
      unit
      minThreshold
      isLowStock
      familyId
      updatedAt
      item {
        id
        name
        category
        familyId
      }
      lastAdjustedBy {
        id
        firstName
        lastName
        fullName
        email
      }
    }
  }
`;

export const ADJUST_INVENTORY_QUANTITY_MUTATION = gql`
  mutation AdjustInventoryQuantity($input: AdjustInventoryQuantityInput!) {
    adjustInventoryQuantity(input: $input) {
      id
      currentQuantity
      unit
      minThreshold
      isLowStock
      familyId
      updatedAt
      item {
        id
        name
        category
        familyId
      }
      lastAdjustedBy {
        id
        firstName
        lastName
        fullName
        email
      }
    }
  }
`;

export const APPLY_PURCHASE_TO_INVENTORY_MUTATION = gql`
  mutation ApplyPurchaseToInventory($purchaseId: ID!) {
    applyPurchaseToInventory(purchaseId: $purchaseId) {
      id
      currentQuantity
      unit
      minThreshold
      isLowStock
      familyId
      updatedAt
      item {
        id
        name
        category
        familyId
      }
      lastAdjustedBy {
        id
        firstName
        lastName
        fullName
        email
      }
    }
  }
`;
