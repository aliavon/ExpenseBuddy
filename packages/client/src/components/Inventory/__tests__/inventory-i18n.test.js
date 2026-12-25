import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';

import i18n from '../../../i18n';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import { ADJUST_INVENTORY_QUANTITY_MUTATION, GET_INVENTORY_MOVEMENTS_QUERY } from '../../../gql/inventory';
import {
  ADJUST_INVENTORY_REASON,
  ADJUST_INVENTORY_REASON_OPTIONS,
  getInventoryReasonLabelKey,
} from '../../../constants/inventoryReasons';
import AdjustQuantityModal from '../AdjustQuantityModal';
import InventoryMovementsPanel from '../InventoryMovementsPanel';
import UpsertInventoryModal from '../UpsertInventoryModal';

jest.mock('baseui/toast', () => ({
  ...jest.requireActual('baseui/toast'),
  toaster: { positive: jest.fn(), negative: jest.fn(), info: jest.fn() },
}));

jest.mock('baseui/select', () => ({
  Select: ({ value, onChange, options, placeholder }) => (
    <select
      aria-label={placeholder || 'select'}
      value={value?.[0]?.id || ''}
      onChange={e => {
        const opt = options.find(o => o.id === e.target.value);
        onChange({ value: opt ? [opt] : [] });
      }}
    >
      <option value="">{placeholder}</option>
      {options.map(o => (
        <option key={o.id} value={o.id}>{o.label}</option>
      ))}
    </select>
  ),
}));

const stock = { id: 's1', item: { id: 'i1', name: 'Cukier', category: 'Spożywcze' }, currentQuantity: 3, unit: 'kg' };

describe('inventory translation', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('keeps stable reason codes and exposes label keys', () => {
    expect(ADJUST_INVENTORY_REASON_OPTIONS.map(o => o.id)).toEqual(['CONSUMPTION', 'MANUAL_ADJUST']);
    expect(getInventoryReasonLabelKey('LIST_CHECKOUT')).toBe('inventory.reasons.LIST_CHECKOUT');
    expect(ADJUST_INVENTORY_REASON_OPTIONS.every(o => !('label' in o))).toBe(true);
  });

  it('shows the adjust modal in Polish and still sends the reason code', async () => {
    const adjusted = jest.fn(() => ({ data: { adjustInventoryQuantity: { id: 's1', currentQuantity: 1 } } }));
    const mocks = [
      {
        request: {
          query: ADJUST_INVENTORY_QUANTITY_MUTATION,
          variables: { input: { itemId: 'i1', delta: -2, reason: ADJUST_INVENTORY_REASON.CONSUMPTION, note: '' } },
        },
        result: adjusted,
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <AdjustQuantityModal isOpen onClose={jest.fn()} refetch={jest.fn()} stock={stock} />
      </MockedProvider>
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Koryguj ilość')).toBeInTheDocument();
    expect(screen.getByText('Cukier · obecnie: 3 kg')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Zużycie' })).toBeInTheDocument();

    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '-2' } });
    fireEvent.change(screen.getByLabelText('Powód'), { target: { value: 'CONSUMPTION' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zastosuj' }));

    await waitFor(() => expect(adjusted).toHaveBeenCalled());
  });

  it('shows movement reasons in Polish', async () => {
    const mocks = [
      {
        request: { query: GET_INVENTORY_MOVEMENTS_QUERY },
        variableMatcher: () => true,
        result: {
          data: {
            getInventoryMovements: {
              items: [
                { id: 'm1', delta: 2, resultingQuantity: 5, reason: 'LIST_CHECKOUT', note: '', createdAt: '2026-12-25' },
                { id: 'm2', delta: -1, resultingQuantity: 4, reason: 'SOMETHING_NEW', note: '', createdAt: '2026-12-26' },
              ],
            },
          },
        },
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <InventoryMovementsPanel itemId="i1" itemLabel="Cukier" onClear={jest.fn()} />
      </MockedProvider>
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Ruchy — Cukier')).toBeInTheDocument();
    expect(await screen.findByText(/Odhaczenie na liście zakupów/)).toBeInTheDocument();
    expect(screen.getByText(/SOMETHING_NEW/)).toBeInTheDocument();
  });

  it('shows the upsert modal in Polish', async () => {
    renderWithI18n(
      <MockedProvider mocks={[]} addTypename={false}>
        <UpsertInventoryModal isOpen onClose={jest.fn()} refetch={jest.fn()} initialStock={{ ...stock, minThreshold: 1 }} />
      </MockedProvider>
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Edytuj pozycję zapasów')).toBeInTheDocument();
    expect(screen.getByText('Próg niskiego stanu (min)')).toBeInTheDocument();
    expect(screen.getByText('Cukier').tagName).toBe('STRONG');
  });
});
