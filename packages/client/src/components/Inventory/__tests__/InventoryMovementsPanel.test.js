import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import { MockedProvider } from '@apollo/client/testing';
import InventoryMovementsPanel from '../InventoryMovementsPanel';
import { GET_INVENTORY_MOVEMENTS_QUERY } from '../../../gql/inventory';

describe('InventoryMovementsPanel', () => {
  it('shows empty hint when no item selected', () => {
    renderWithI18n(
      <MockedProvider mocks={[]} addTypename={false}>
        <InventoryMovementsPanel itemId={null} itemLabel="" onClear={jest.fn()} />
      </MockedProvider>
    );
    expect(screen.getByTestId('inventory-movements-empty')).toBeInTheDocument();
  });

  it('loads movements for itemId', async () => {
    const mocks = [
      {
        request: {
          query: GET_INVENTORY_MOVEMENTS_QUERY,
          variables: {
            filters: { itemId: 'it1' },
            pagination: { page: 1, limit: 50 },
            sort: { sortBy: 'createdAt', sortOrder: 'desc' },
          },
        },
        result: {
          data: {
            getInventoryMovements: {
              items: [
                {
                  id: 'm1',
                  delta: -1,
                  resultingQuantity: 4,
                  reason: 'CONSUMPTION',
                  note: '',
                  createdAt: '2024-01-01T00:00:00.000Z',
                  item: { id: 'it1', name: 'X', category: 'Y', familyId: 'f1' },
                  purchase: null,
                  shoppingList: null,
                  createdBy: null,
                },
              ],
              pagination: {
                currentPage: 1,
                nextPage: null,
                totalPages: 1,
                totalCount: 1,
              },
            },
          },
        },
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <InventoryMovementsPanel
          itemId="it1"
          itemLabel="Sugar"
          onClear={jest.fn()}
        />
      </MockedProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('inventory-movements-panel')).toBeInTheDocument();
    });
    expect(screen.getByText(/movements/i)).toBeInTheDocument();
    expect(screen.getByText(/sugar/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/Consumption \/ use/)).toBeInTheDocument();
    });
  });
});
