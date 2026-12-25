import React from 'react';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { toaster } from 'baseui/toast';

import i18n from '../../../i18n';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import { ADD_PURCHASES_QUERY, GET_ITEMS_BY_NAMES_QUERY } from '../../../gql';
import AddPurchasesComponent from '../index';
import { useSavePurchases } from '../use-save-purchases';

jest.mock('baseui/toast', () => ({
  ...jest.requireActual('baseui/toast'),
  toaster: { positive: jest.fn(), negative: jest.fn(), info: jest.fn() },
}));
jest.mock('../../form/category-select', () => () => <div />);
jest.mock('../../form/name-select', () => () => <div />);

const renderScreen = () =>
  renderWithI18n(
    <MockedProvider mocks={[]} addTypename={false}>
      <AddPurchasesComponent />
    </MockedProvider>
  );

describe('AddPurchasesComponent translation', () => {
  beforeEach(() => jest.clearAllMocks());

  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('shows English text and a plain amount with en', () => {
    renderScreen();

    expect(screen.getByText('Add Purchases')).toBeInTheDocument();
    expect(screen.getByText('Guess Categories')).toBeInTheDocument();
    expect(screen.getByText('Price(zł)*')).toBeInTheDocument();
    expect(screen.getByText('Save 0.00 zł')).toBeInTheDocument();
    expect(screen.getByText('Add to inventory')).toBeInTheDocument();
  });

  it('shows Polish text with pl', async () => {
    renderScreen();
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Dodaj zakupy')).toBeInTheDocument();
    expect(screen.getByText('Zgadnij kategorie')).toBeInTheDocument();
    expect(screen.getByText('Ilość*')).toBeInTheDocument();
    expect(screen.getByText('Zapisz 0,00 zł')).toBeInTheDocument();
    expect(screen.getByText('Dodaj do zapasów')).toBeInTheDocument();
    expect(screen.getByText('kopiuj')).toBeInTheDocument();
    expect(screen.queryByText('Add Purchases')).not.toBeInTheDocument();
  });

  it('shows the save toast in the active language', async () => {
    const purchase = { name: 'Milk', category: 'Dairy', price: 3, quantity: 1, unit: 'pcs' };
    const mocks = [
      {
        request: { query: GET_ITEMS_BY_NAMES_QUERY, variables: { names: ['Milk'] } },
        result: { data: { items: [{ id: 'i1', name: 'Milk', category: 'Dairy' }] } },
      },
      {
        request: {
          query: ADD_PURCHASES_QUERY,
          variables: { purchases: [{ price: 3, quantity: 1, unit: 'pcs', itemId: 'i1' }] },
        },
        result: { data: { addPurchases: [] } },
      },
    ];
    const wrapper = ({ children }) => (
      <MockedProvider mocks={mocks} addTypename={false}>{children}</MockedProvider>
    );

    await act(() => i18n.changeLanguage('pl'));
    const { result } = renderHook(() => useSavePurchases(), { wrapper });
    await act(() => result.current[0]({ purchases: [purchase] }));

    await waitFor(() => expect(toaster.positive).toHaveBeenCalled());
    expect(toaster.positive).toHaveBeenCalledWith('Zakupy zostały zapisane!', { autoHideDuration: 3000 });
  });
});
