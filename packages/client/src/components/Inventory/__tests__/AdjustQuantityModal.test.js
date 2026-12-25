import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import { MockedProvider } from '@apollo/client/testing';
import AdjustQuantityModal from '../AdjustQuantityModal';
import { ADJUST_INVENTORY_QUANTITY_MUTATION } from '../../../gql/inventory';
import { ADJUST_INVENTORY_REASON } from '../../../constants/inventoryReasons';

jest.mock('baseui/select', () => ({
  Select: ({ value, onChange, options, placeholder }) => (
    <select
      aria-label={placeholder || 'select'}
      value={value?.[0]?.id || ''}
      onChange={e => {
        const v = e.target.value;
        const opt = options.find(o => o.id === v);
        onChange({ value: opt ? [opt] : [] });
      }}
    >
      <option value="">{placeholder}</option>
      {options.map(o => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

jest.mock('baseui/toast', () => ({
  toaster: {
    positive: jest.fn(),
    negative: jest.fn(),
  },
}));

describe('AdjustQuantityModal', () => {
  const refetch = jest.fn();
  const onClose = jest.fn();

  const stock = {
    id: 's1',
    item: { id: 'it1', name: 'Milk', category: 'Dairy' },
    currentQuantity: 10,
    unit: 'L',
    minThreshold: 2,
    isLowStock: false,
    familyId: 'f1',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };

  it('calls adjust mutation with delta and reason', async () => {
    const mocks = [
      {
        request: {
          query: ADJUST_INVENTORY_QUANTITY_MUTATION,
          variables: {
            input: {
              itemId: 'it1',
              delta: -2,
              reason: ADJUST_INVENTORY_REASON.CONSUMPTION,
              note: 'tea',
            },
          },
        },
        result: {
          data: {
            adjustInventoryQuantity: {
              id: 's1',
              currentQuantity: 8,
              unit: 'L',
              minThreshold: 2,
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
        <AdjustQuantityModal
          isOpen
          onClose={onClose}
          refetch={refetch}
          stock={stock}
        />
      </MockedProvider>
    );

    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '-2' },
    });
    fireEvent.change(screen.getByLabelText('Reason'), {
      target: { value: ADJUST_INVENTORY_REASON.CONSUMPTION },
    });

    const [noteInput] = screen.getAllByRole('textbox');
    fireEvent.change(noteInput, { target: { value: 'tea' } });

    fireEvent.click(screen.getByRole('button', { name: /^apply$/i }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
      expect(refetch).toHaveBeenCalled();
    });
  });
});
