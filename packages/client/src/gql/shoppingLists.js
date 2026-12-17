import { gql } from '@apollo/client';

export const GET_SHOPPING_LISTS_OVERVIEW_QUERY = gql`
  query GetShoppingListsOverview {
    getShoppingLists {
      id
      name
      familyId
      isArchived
      updatedAt
      createdBy {
        id
        fullName
      }
    }
  }
`;

export const GET_SHOPPING_LISTS_QUERY = gql`
  query GetShoppingLists {
    getShoppingLists {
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
      items {
        id
        shoppingListId
        nameSnapshot
        quantity
        unit
        priority
        note
        checked
        source
        item {
          id
          name
          category
          familyId
        }
      }
    }
  }
`;

export const GET_SHOPPING_LIST_QUERY = gql`
  query GetShoppingList($id: ID!) {
    getShoppingList(id: $id) {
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
      items {
        id
        shoppingListId
        nameSnapshot
        quantity
        unit
        priority
        note
        checked
        source
        item {
          id
          name
          category
          familyId
        }
      }
    }
  }
`;

export const CREATE_SHOPPING_LIST_MUTATION = gql`
  mutation CreateShoppingList($input: CreateShoppingListInput!) {
    createShoppingList(input: $input) {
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
        email
      }
      items {
        id
        shoppingListId
        nameSnapshot
        quantity
        unit
        priority
        note
        checked
        source
      }
    }
  }
`;

export const UPDATE_SHOPPING_LIST_MUTATION = gql`
  mutation UpdateShoppingList($input: UpdateShoppingListInput!) {
    updateShoppingList(input: $input) {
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
        email
      }
      items {
        id
        shoppingListId
        nameSnapshot
        quantity
        unit
        priority
        note
        checked
        source
      }
    }
  }
`;

export const DELETE_SHOPPING_LIST_MUTATION = gql`
  mutation DeleteShoppingList($id: ID!) {
    deleteShoppingList(id: $id)
  }
`;

export const ADD_SHOPPING_LIST_ITEMS_MUTATION = gql`
  mutation AddShoppingListItems($items: [AddShoppingListItemInput!]!) {
    addShoppingListItems(items: $items) {
      id
      shoppingListId
      nameSnapshot
      quantity
      unit
      priority
      note
      checked
      source
      item {
        id
        name
        category
        familyId
      }
    }
  }
`;

export const UPDATE_SHOPPING_LIST_ITEMS_MUTATION = gql`
  mutation UpdateShoppingListItems(
    $updates: [UpdateShoppingListItemInput!]!
  ) {
    updateShoppingListItems(updates: $updates) {
      id
      shoppingListId
      nameSnapshot
      quantity
      unit
      priority
      note
      checked
      source
      item {
        id
        name
        category
        familyId
      }
    }
  }
`;

export const DELETE_SHOPPING_LIST_ITEMS_MUTATION = gql`
  mutation DeleteShoppingListItems($ids: [ID!]!) {
    deleteShoppingListItems(ids: $ids)
  }
`;

export const POPULATE_SHOPPING_LIST_FROM_LOW_STOCK_MUTATION = gql`
  mutation PopulateShoppingListFromLowStock(
    $input: PopulateShoppingListFromLowStockInput!
  ) {
    populateShoppingListFromLowStock(input: $input) {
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
        email
      }
      items {
        id
        shoppingListId
        nameSnapshot
        quantity
        unit
        priority
        note
        checked
        source
        item {
          id
          name
          category
          familyId
        }
      }
    }
  }
`;
