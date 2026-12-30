import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { toaster } from 'baseui/toast';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import AddShoppingListItemModal from '../AddShoppingListItemModal';
import { GET_ITEMS_QUERY } from '../../../gql/item';
import { ADD_SHOPPING_LIST_ITEMS_MUTATION } from '../../../gql/shoppingLists';

jest.mock('baseui/select', () => ({
  Select: ({ value, onChange, options, placeholder }) => (
    <select
      aria-label={placeholder || 'priority'}
      value={value?.[0]?.id || ''}
      onChange={e => {
        const opt = options.find(o => o.id === e.target.value);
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
  toaster: { positive: jest.fn(), negative: jest.fn() },
}));

const CATALOG = 'None — manual name below';

const itemsMock = {
  request: { query: GET_ITEMS_QUERY },
  result: {
    data: {
      items: [
        { id: 'it1', name: 'Milk', category: 'Dairy' },
        { id: 'it2', name: 'Salt', category: null },
      ],
    },
  },
};

const addedLine = (row) => ({
  id: 'line1',
  shoppingListId: 'l1',
  nameSnapshot: row.nameSnapshot,
  quantity: row.quantity,
  unit: row.unit,
  priority: row.priority,
  note: null,
  checked: false,
  source: 'MANUAL',
  item: row.itemId ? { id: row.itemId, name: row.nameSnapshot, category: 'Dairy', familyId: 'f1' } : null,
});

const addMock = (row, result) => ({
  request: { query: ADD_SHOPPING_LIST_ITEMS_MUTATION, variables: { items: [row] } },
  ...(result || { result: { data: { addShoppingListItems: [addedLine(row)] } } }),
});

function renderModal(mocks) {
  const handlers = { onClose: jest.fn(), refetch: jest.fn() };
  renderWithI18n(
    <MockedProvider mocks={mocks} addTypename={false}>
      <AddShoppingListItemModal isOpen shoppingListId="l1" {...handlers} />
    </MockedProvider>
  );
  return handlers;
}

const nameInput = () => screen.getByPlaceholderText('Product name');
const quantityInput = () => screen.getByRole('spinbutton');
const unitInput = () => screen.getByDisplayValue('pcs');
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Add' }));

describe('AddShoppingListItemModal', () => {
  beforeEach(() => jest.clearAllMocks());

  it('adds a manual line with the default unit and priority', async () => {
    const handlers = renderModal([
      itemsMock,
      addMock({ shoppingListId: 'l1', nameSnapshot: 'Bread', quantity: 2, unit: 'pcs', priority: 'MEDIUM' }),
    ]);

    fireEvent.change(nameInput(), { target: { value: ' Bread ' } });
    fireEvent.change(quantityInput(), { target: { value: '2' } });
    submit();

    await waitFor(() => expect(handlers.onClose).toHaveBeenCalled());
    expect(handlers.refetch).toHaveBeenCalled();
    expect(toaster.positive).toHaveBeenCalledWith('Item added', {});
  });

  it('takes the name from a catalog item and links the line to it', async () => {
    const handlers = renderModal([
      itemsMock,
      addMock({ shoppingListId: 'l1', nameSnapshot: 'Milk', quantity: 3, unit: 'L', priority: 'HIGH', itemId: 'it1' }),
    ]);

    await screen.findByText('Milk (Dairy)');
    expect(screen.getByText('Salt (—)')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(CATALOG), { target: { value: 'it1' } });
    expect(nameInput()).toHaveValue('Milk');

    fireEvent.change(quantityInput(), { target: { value: '3' } });
    fireEvent.change(unitInput(), { target: { value: 'L' } });
    fireEvent.change(screen.getByLabelText('priority'), { target: { value: 'HIGH' } });
    submit();

    await waitFor(() => expect(handlers.onClose).toHaveBeenCalled());
  });

  it('falls back to the typed name when the catalog choice is cleared', async () => {
    const handlers = renderModal([
      itemsMock,
      addMock({ shoppingListId: 'l1', nameSnapshot: 'Oat milk', quantity: 1, unit: 'pcs', priority: 'MEDIUM' }),
    ]);

    await screen.findByText('Milk (Dairy)');
    fireEvent.change(screen.getByLabelText(CATALOG), { target: { value: 'it1' } });
    fireEvent.change(screen.getByLabelText(CATALOG), { target: { value: '' } });
    fireEvent.change(nameInput(), { target: { value: 'Oat milk' } });
    fireEvent.change(screen.getByLabelText('priority'), { target: { value: '' } });
    submit();

    await waitFor(() => expect(handlers.onClose).toHaveBeenCalled());
  });

  it.each([
    ['an empty name', {}, 'Name is required (pick an item or type a name)'],
    ['a zero quantity', { name: 'Bread', quantity: '0' }, 'Quantity must be a positive number'],
    ['a non-numeric quantity', { name: 'Bread', quantity: '' }, 'Quantity must be a positive number'],
    ['an empty unit', { name: 'Bread', unit: '  ' }, 'Unit is required'],
  ])('refuses %s without calling the server', (_label, input, message) => {
    const handlers = renderModal([itemsMock]);

    if (input.name) fireEvent.change(nameInput(), { target: { value: input.name } });
    if (input.quantity !== undefined) fireEvent.change(quantityInput(), { target: { value: input.quantity } });
    if (input.unit !== undefined) fireEvent.change(unitInput(), { target: { value: input.unit } });
    submit();

    expect(toaster.negative).toHaveBeenCalledWith(message, {});
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it('shows the server error and keeps the modal open', async () => {
    const handlers = renderModal([
      itemsMock,
      addMock(
        { shoppingListId: 'l1', nameSnapshot: 'Bread', quantity: 1, unit: 'pcs', priority: 'MEDIUM' },
        { error: new Error('Shopping list is archived') }
      ),
    ]);

    fireEvent.change(nameInput(), { target: { value: 'Bread' } });
    submit();

    await waitFor(() =>
      expect(toaster.negative).toHaveBeenCalledWith('Shopping list is archived', {})
    );
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it('closes on cancel', () => {
    const handlers = renderModal([itemsMock]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(handlers.onClose).toHaveBeenCalled();
  });
});
