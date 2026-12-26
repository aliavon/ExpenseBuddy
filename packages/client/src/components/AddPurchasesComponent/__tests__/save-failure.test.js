import React from 'react';
import { act, renderHook, screen, waitFor, fireEvent } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { toaster } from 'baseui/toast';

import renderWithI18n from '../../../test-utils/render-with-i18n';
import { ADD_PURCHASES_QUERY, ADD_ITEMS_MUTATION, GET_ITEMS_BY_NAMES_QUERY } from '../../../gql';
import AddPurchasesComponent from '../index';
import { useSavePurchases } from '../use-save-purchases';

jest.mock('baseui/toast', () => ({
  ...jest.requireActual('baseui/toast'),
  toaster: { positive: jest.fn(), negative: jest.fn(), info: jest.fn() },
}));
jest.mock('../../form/category-select', () => ({ value, onChange }) => (
  <input aria-label="category" value={value} onChange={e => onChange(e.target.value)} />
));
jest.mock('../../form/name-select', () => ({ value, onChange }) => (
  <input aria-label="name" value={value} onChange={e => onChange(e.target.value)} />
));

const item = (id, name, category) => ({ id, name, category });
const itemsMock = (names, items) => ({
  request: { query: GET_ITEMS_BY_NAMES_QUERY, variables: { names } },
  result: { data: { items } },
});
const row = (name, category, extra = {}) => ({
  name,
  category,
  price: 3,
  quantity: 1,
  unit: 'pcs',
  ...extra,
});

const hookWrapper = mocks => ({ children }) => (
  <MockedProvider mocks={mocks} addTypename={false}>{children}</MockedProvider>
);

describe('saving purchases from the add screen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('keeps the typed rows and shows an error toast when the mutation is rejected', async () => {
    const mocks = [
      itemsMock(['Milk'], [item('i1', 'Milk', 'Dairy')]),
      {
        request: {
          query: ADD_PURCHASES_QUERY,
          variables: {
            purchases: [
              {
                quantity: 2,
                unit: 'pcs',
                price: 5,
                discount: 0,
                date: new Date().toISOString().split('T')[0],
                note: '',
                applyToInventory: false,
                itemId: 'i1',
              },
            ],
          },
        },
        error: new Error('Server unavailable'),
      },
    ];
    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <AddPurchasesComponent />
      </MockedProvider>
    );

    fireEvent.change(screen.getByLabelText('category'), { target: { value: 'Dairy' } });
    fireEvent.change(screen.getByLabelText('name'), { target: { value: 'Milk' } });
    const [quantity, price] = screen.getAllByRole('spinbutton');
    fireEvent.change(quantity, { target: { value: '2' } });
    fireEvent.change(price, { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }));

    await waitFor(() => expect(toaster.negative).toHaveBeenCalled());
    expect(toaster.negative.mock.calls[0][0]).toMatch(/Server unavailable/);
    expect(screen.getByLabelText('name')).toHaveValue('Milk');
    expect(screen.getByLabelText('category')).toHaveValue('Dairy');
    expect(screen.getAllByRole('spinbutton')[0]).toHaveValue(2);
    expect(screen.getAllByRole('spinbutton')[1]).toHaveValue(5);
  });
});

describe('useSavePurchases', () => {
  beforeEach(() => jest.clearAllMocks());

  it('resolves true after a successful save', async () => {
    const mocks = [
      itemsMock(['Milk'], [item('i1', 'Milk', 'Dairy')]),
      {
        request: {
          query: ADD_PURCHASES_QUERY,
          variables: { purchases: [{ price: 3, quantity: 1, unit: 'pcs', itemId: 'i1' }] },
        },
        result: { data: { addPurchases: [] } },
      },
    ];
    const { result } = renderHook(() => useSavePurchases(), { wrapper: hookWrapper(mocks) });

    let outcome;
    await act(async () => {
      outcome = await result.current[0]({ purchases: [row('Milk', 'Dairy')] });
    });

    expect(outcome).toBe(true);
    expect(toaster.positive).toHaveBeenCalled();
  });

  it('resolves false and shows the error when the mutation is rejected', async () => {
    const mocks = [
      itemsMock(['Milk'], [item('i1', 'Milk', 'Dairy')]),
      {
        request: {
          query: ADD_PURCHASES_QUERY,
          variables: { purchases: [{ price: 3, quantity: 1, unit: 'pcs', itemId: 'i1' }] },
        },
        error: new Error('Server unavailable'),
      },
    ];
    const { result } = renderHook(() => useSavePurchases(), { wrapper: hookWrapper(mocks) });

    let outcome;
    await act(async () => {
      outcome = await result.current[0]({ purchases: [row('Milk', 'Dairy')] });
    });

    expect(outcome).toBe(false);
    expect(toaster.negative).toHaveBeenCalledWith(
      expect.stringContaining('Server unavailable'),
      expect.anything()
    );
    expect(toaster.positive).not.toHaveBeenCalled();
  });

  it('gives two rows with one name and different categories two different items', async () => {
    const mocks = [
      itemsMock(['Cream'], [item('i-food', 'Cream', 'Food'), item('i-care', 'Cream', 'Care')]),
      {
        request: {
          query: ADD_PURCHASES_QUERY,
          variables: {
            purchases: [
              { price: 3, quantity: 1, unit: 'pcs', itemId: 'i-food' },
              { price: 3, quantity: 1, unit: 'pcs', itemId: 'i-care' },
            ],
          },
        },
        result: { data: { addPurchases: [] } },
      },
    ];
    const { result } = renderHook(() => useSavePurchases(), { wrapper: hookWrapper(mocks) });

    let outcome;
    await act(async () => {
      outcome = await result.current[0]({
        purchases: [row('Cream', 'Food'), row('Cream', 'Care')],
      });
    });

    expect(outcome).toBe(true);
  });

  it('creates both items when neither exists yet and keeps them apart', async () => {
    const mocks = [
      itemsMock(['Cream'], []),
      {
        request: {
          query: ADD_ITEMS_MUTATION,
          variables: {
            items: [
              { name: 'Cream', category: 'Food' },
              { name: 'Cream', category: 'Care' },
            ],
          },
        },
        result: {
          data: { addItems: [item('n-food', 'Cream', 'Food'), item('n-care', 'Cream', 'Care')] },
        },
      },
      {
        request: {
          query: ADD_PURCHASES_QUERY,
          variables: {
            purchases: [
              { price: 3, quantity: 1, unit: 'pcs', itemId: 'n-food' },
              { price: 3, quantity: 1, unit: 'pcs', itemId: 'n-care' },
            ],
          },
        },
        result: { data: { addPurchases: [] } },
      },
    ];
    const { result } = renderHook(() => useSavePurchases(), { wrapper: hookWrapper(mocks) });

    let outcome;
    await act(async () => {
      outcome = await result.current[0]({
        purchases: [row('Cream', 'Food'), row('Cream', 'Care')],
      });
    });

    expect(outcome).toBe(true);
  });

  it('shows an error instead of throwing a TypeError when an item cannot be found', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation();
    const mocks = [
      itemsMock(['Ghost'], []),
      {
        request: { query: ADD_ITEMS_MUTATION, variables: { items: [{ name: 'Ghost', category: 'Food' }] } },
        result: { data: { addItems: [] } },
      },
    ];
    const { result } = renderHook(() => useSavePurchases(), { wrapper: hookWrapper(mocks) });

    let outcome;
    await act(async () => {
      outcome = await result.current[0]({ purchases: [row('Ghost', 'Food')] });
    });

    expect(outcome).toBe(false);
    const message = toaster.negative.mock.calls[0][0];
    expect(message).toContain('Ghost');
    expect(message).not.toMatch(/Cannot read|undefined/);
    errorSpy.mockRestore();
  });
});
