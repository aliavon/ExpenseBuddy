import React from 'react';
import { act, screen, waitFor, fireEvent } from '@testing-library/react';
import i18n from '../../../i18n';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import { MockedProvider } from '@apollo/client/testing';
import InventoryPage from '../InventoryPage';
import { GET_INVENTORY_STOCKS_QUERY } from '../../../gql/inventory';

jest.mock('baseui/notification', () => ({
  Notification: ({ children, ...rest }) => (
    <div testid="notification" {...rest}>
      {children}
    </div>
  ),
}));

jest.mock('baseui/data-table', () => ({
  StatefulDataTable: function MockTable({ rows }) {
    return (
      <div testid="inventory-stocks-table">
        {rows?.length ?? 0}
        {' '}
        rows
      </div>
    );
  },
  StringColumn: jest.fn(() => ({})),
  NumericalColumn: jest.fn(() => ({})),
  CustomColumn: jest.fn(() => ({})),
}));

jest.mock('baseui/toast', () => ({
  toaster: {
    positive: jest.fn(),
    negative: jest.fn(),
  },
}));

const stockRow = {
  id: 'stock-1',
  item: {
    id: 'item-1',
    name: 'Apple',
    category: 'Fruit',
    familyId: 'fam-1',
  },
  currentQuantity: 2,
  unit: 'kg',
  minThreshold: 10,
  isLowStock: true,
  familyId: 'fam-1',
  updatedAt: '2024-01-01T00:00:00.000Z',
  lastAdjustedBy: null,
};

const successResult = {
  getInventoryStocks: {
    items: [stockRow],
    pagination: {
      currentPage: 1,
      nextPage: null,
      totalPages: 1,
      totalCount: 1,
    },
  },
};

describe('InventoryPage', () => {
  it('shows loading then table data', async () => {
    const mocks = [
      {
        request: {
          query: GET_INVENTORY_STOCKS_QUERY,
        },
        variableMatcher: () => true,
        result: { data: successResult },
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <InventoryPage />
      </MockedProvider>
    );

    expect(screen.getByTestId('inventory-loading')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('inventory-stocks-table')).toHaveTextContent('1 rows');
    });

    expect(screen.getByTestId('inventory-page')).toBeInTheDocument();
    expect(screen.getByText('Inventory')).toBeInTheDocument();
  });

  it('shows the page in Polish with pl', async () => {
    const mocks = [
      {
        request: { query: GET_INVENTORY_STOCKS_QUERY },
        variableMatcher: () => true,
        result: { data: successResult },
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <InventoryPage />
      </MockedProvider>
    );
    await screen.findByTestId('inventory-page');
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Zapasy')).toBeInTheDocument();
    expect(screen.getByText('Dodaj pozycję')).toBeInTheDocument();
    expect(screen.getByText('Pokaż tylko niski stan')).toBeInTheDocument();
    expect(screen.getByText('Strona 1 z 1')).toBeInTheDocument();
    expect(screen.getByText(/Wybierz „Ruchy”/)).toBeInTheDocument();
    await act(() => i18n.changeLanguage('en'));
  });

  it('shows error notification when query fails', async () => {
    const mocks = [
      {
        request: {
          query: GET_INVENTORY_STOCKS_QUERY,
        },
        variableMatcher: () => true,
        error: new Error('Network down'),
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <InventoryPage />
      </MockedProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('inventory-error')).toBeInTheDocument();
    });
    expect(screen.getByText(/network down/i)).toBeInTheDocument();
  });

  it('refetches with lowStockOnly when checkbox toggled', async () => {
    const mocks = [
      {
        request: {
          query: GET_INVENTORY_STOCKS_QUERY,
        },
        variableMatcher: () => true,
        result: { data: successResult },
      },
      {
        request: {
          query: GET_INVENTORY_STOCKS_QUERY,
        },
        variableMatcher: () => true,
        result: { data: successResult },
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <InventoryPage />
      </MockedProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('inventory-page')).toBeInTheDocument();
    });

    const cb = screen.getByRole('checkbox', { name: /show low stock only/i });
    fireEvent.click(cb);

    await waitFor(() => {
      expect(screen.getByText(/low-stock filter on/i)).toBeInTheDocument();
    });
  });
});
