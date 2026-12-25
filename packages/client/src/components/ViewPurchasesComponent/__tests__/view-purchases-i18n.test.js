import React from 'react';
import { act, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { gql } from '@apollo/client';

import i18n from '../../../i18n';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import BaseuiLocale from '../../../i18n/BaseuiLocale';
import { getBaseuiLocale } from '../../../i18n/baseui-locale';
import ViewPurchasesComponent from '../index';
import { buildColumns } from '../table-data';

// Same document as the component's query, so the mock matches
const GET_PURCHASES_BY_DATE = gql`
  query GetPurchasesByDate($startDate: String!, $endDate: String!) {
    purchasesByDate: getPurchases(from: $startDate, to: $endDate) {
      id
      quantity
      unit
      price
      discount
      date
      note
      item {
        id
        name
        category
      }
    }
  }
`;

const lastDate = new Date(2026, 11, 25, 12).getTime().toString();

const mocks = [
  {
    request: { query: GET_PURCHASES_BY_DATE },
    variableMatcher: () => true,
    maxUsageCount: 10,
    result: {
      data: {
        purchasesByDate: [
          {
            id: 'p1',
            quantity: 1,
            unit: 'pcs',
            price: 12345.5,
            discount: 0,
            date: lastDate,
            note: '',
            item: { id: 'i1', name: 'Milk', category: 'Dairy' },
          },
        ],
      },
    },
  },
];

const renderScreen = () =>
  renderWithI18n(
    <MockedProvider mocks={mocks} addTypename={false}>
      <BaseuiLocale>
        <ViewPurchasesComponent />
      </BaseuiLocale>
    </MockedProvider>
  );

describe('ViewPurchasesComponent translation', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('shows English title, sum and last date with en', async () => {
    renderScreen();

    expect(await screen.findByText('View Purchases')).toBeInTheDocument();
    expect(screen.getByText('Select Date Range')).toBeInTheDocument();
    expect(screen.getByText(/Sum:\s*12,345\.50 zł/)).toBeInTheDocument();
    expect(screen.getByText('Last: 12/25/2026')).toBeInTheDocument();
  });

  it('shows Polish title, sum, last date and column headers with pl', async () => {
    renderScreen();
    await screen.findByText('View Purchases');
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Przeglądaj zakupy')).toBeInTheDocument();
    expect(screen.getByText('Wybierz zakres dat')).toBeInTheDocument();
    expect(screen.getByText(/Suma:\s*12[\s\u00a0]345,50 zł/)).toBeInTheDocument();
    expect(screen.getByText('Ostatni: 25.12.2026')).toBeInTheDocument();
  });

  it('builds table columns with translated titles and a language-specific date format', async () => {
    await act(() => i18n.changeLanguage('pl'));
    const pl = buildColumns(i18n.t.bind(i18n));
    await act(() => i18n.changeLanguage('en'));
    const en = buildColumns(i18n.t.bind(i18n));

    expect(pl.map(column => column.title)).toEqual([
      'Nazwa', 'Ilość', 'Jednostka', 'Cena (zł)', 'Kategoria', 'Rabat', 'Data', 'Notatka',
    ]);
    expect(en.map(column => column.title)).toEqual([
      'Name', 'Quantity', 'Unit', 'Price (zł)', 'Category', 'Discount', 'Date', 'Note',
    ]);
  });
});

describe('baseui locale', () => {
  it('translates table filter and empty state texts to Polish and keeps English as is', () => {
    expect(getBaseuiLocale('pl').datatable.filterAdd).toBe('Dodaj filtr');
    expect(getBaseuiLocale('pl').datatable.emptyState).toMatch(/Żaden wiersz/);
    expect(getBaseuiLocale('pl').pagination.next).toBe('Następna');
    expect(getBaseuiLocale('en').datatable.filterAdd).toBe('Add Filter');
    expect(getBaseuiLocale('de').datatable.filterAdd).toBe('Add Filter');
  });
});
