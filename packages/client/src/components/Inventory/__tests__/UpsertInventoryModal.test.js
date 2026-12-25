import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import { MockedProvider } from '@apollo/client/testing';
import UpsertInventoryModal from '../UpsertInventoryModal';
import { UPSERT_INVENTORY_STOCK_MUTATION } from '../../../gql/inventory';

jest.mock('baseui/toast', () => ({
  toaster: {
    positive: jest.fn(),
    negative: jest.fn(),
  },
}));

describe('UpsertInventoryModal', () => {
  const refetch = jest.fn();
  const onClose = jest.fn();

  const initialStock = {
    id: 's1',
    item: { id: 'it1', name: 'Milk', category: 'Dairy' },
    unit: 'L',
    minThreshold: 1,
    currentQuantity: 3,
    isLowStock: false,
    familyId: 'f1',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  it('submits upsert mutation when editing', async () => {
    const mocks = [
      {
        request: {
          query: UPSERT_INVENTORY_STOCK_MUTATION,
          variables: {
            input: {
              itemId: 'it1',
              unit: 'L',
              minThreshold: 4,
              currentQuantity: 10,
            },
          },
        },
        result: {
          data: {
            upsertInventoryStock: {
              id: 's1',
              currentQuantity: 10,
              unit: 'L',
              minThreshold: 4,
              isLowStock: false,
              familyId: 'f1',
              updatedAt: '2024-01-02T00:00:00.000Z',
              item: { id: 'it1', name: 'Milk', category: 'Dairy', familyId: 'f1' },
              lastAdjustedBy: null,
            },
          },
        },
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <UpsertInventoryModal
          isOpen
          onClose={onClose}
          refetch={refetch}
          initialStock={initialStock}
        />
      </MockedProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/edit inventory line/i)).toBeInTheDocument();
    });

    const spinbuttons = screen.getAllByRole('spinbutton');
    fireEvent.change(spinbuttons[0], { target: { value: '4' } });
    fireEvent.change(spinbuttons[1], { target: { value: '10' } });

    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
      expect(refetch).toHaveBeenCalled();
    });
  });
});
