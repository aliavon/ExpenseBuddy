import {
  GET_INVENTORY_STOCKS_QUERY,
  GET_INVENTORY_MOVEMENTS_QUERY,
  UPSERT_INVENTORY_STOCK_MUTATION,
  ADJUST_INVENTORY_QUANTITY_MUTATION,
  APPLY_PURCHASE_TO_INVENTORY_MUTATION,
} from '../inventory';

describe('inventory gql documents', () => {
  const docs = [
    GET_INVENTORY_STOCKS_QUERY,
    GET_INVENTORY_MOVEMENTS_QUERY,
    UPSERT_INVENTORY_STOCK_MUTATION,
    ADJUST_INVENTORY_QUANTITY_MUTATION,
    APPLY_PURCHASE_TO_INVENTORY_MUTATION,
  ];

  it('exports five operations', () => {
    expect(docs).toHaveLength(5);
  });

  it('each document parses as GraphQL', () => {
    docs.forEach((doc) => {
      expect(doc).toBeDefined();
      expect(doc.kind).toBe('Document');
    });
  });
});
