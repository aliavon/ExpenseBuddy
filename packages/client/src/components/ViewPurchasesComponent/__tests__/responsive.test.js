import React from 'react';
import { act, screen, within } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';

import renderWithI18n from '../../../test-utils/render-with-i18n';
import BaseuiLocale from '../../../i18n/BaseuiLocale';
import { installViewport } from '../../../test-utils/mock-viewport';
import Table from '../table-data';
import PurchaseCardList from '../PurchaseCardList';

const date = new Date(2026, 11, 25, 12).getTime().toString();
const data = [
  {
    id: 'p1',
    quantity: 2,
    unit: 'kg',
    price: 12.5,
    discount: 10,
    date,
    note: 'ripe',
    item: { id: 'i1', name: 'Apples', category: 'Fruit' },
  },
];

const renderTable = () =>
  renderWithI18n(
    <MockedProvider mocks={[]} addTypename={false}>
      <BaseuiLocale>
        <Table data={data} />
      </BaseuiLocale>
    </MockedProvider>
  );

describe('purchases layout by breakpoint', () => {
  let viewport;
  afterEach(() => viewport.remove());

  it('renders cards with every field on mobile and no table', async () => {
    viewport = installViewport(375);
    renderTable();
    await act(async () => {});

    expect(screen.queryByTestId('purchases-table')).not.toBeInTheDocument();
    const card = screen.getByTestId('purchase-card');
    expect(within(card).getByText('Apples')).toBeInTheDocument();
    expect(card).toHaveTextContent('Fruit');
    expect(card).toHaveTextContent('2 kg');
    expect(card).toHaveTextContent('Price (zł): 12.50');
    expect(card).toHaveTextContent('10%');
    expect(card).toHaveTextContent('12/25/2026');
    expect(card).toHaveTextContent('ripe');
  });

  it('renders the table on desktop and no cards', async () => {
    viewport = installViewport(1280);
    renderTable();
    await act(async () => {});

    expect(screen.getByTestId('purchases-table')).toBeInTheDocument();
    expect(screen.queryByTestId('purchase-card')).not.toBeInTheDocument();
  });

  it('card actions call the edit handlers with touch-sized buttons', () => {
    viewport = installViewport(375);
    const onEditPurchase = jest.fn();
    const onEditCategory = jest.fn();
    renderWithI18n(
      <PurchaseCardList data={data} onEditPurchase={onEditPurchase} onEditCategory={onEditCategory} />
    );
    screen.getByText('Edit Purchase').click();
    screen.getByText('Edit Category').click();
    expect(onEditPurchase).toHaveBeenCalledWith(data[0]);
    expect(onEditCategory).toHaveBeenCalledWith(data[0].item);
  });
});
