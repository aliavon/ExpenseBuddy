import React from 'react';
import { screen, within } from '@testing-library/react';

import renderWithI18n from '../../../test-utils/render-with-i18n';
import { installViewport } from '../../../test-utils/mock-viewport';
import InventoryStocksTable from '../InventoryStocksTable';

const data = [
  {
    id: 's1',
    currentQuantity: 2.5,
    unit: 'kg',
    minThreshold: 3,
    isLowStock: true,
    item: { id: 'i1', name: 'Sugar', category: 'Pantry' },
  },
];

describe('InventoryStocksTable layout by breakpoint', () => {
  let viewport;
  afterEach(() => viewport.remove());

  it('renders a card with every field and the three actions on mobile', () => {
    viewport = installViewport(375);
    const onEdit = jest.fn();
    const onAdjust = jest.fn();
    const onShowMovements = jest.fn();
    renderWithI18n(
      <InventoryStocksTable
        data={data}
        onEdit={onEdit}
        onAdjust={onAdjust}
        onShowMovements={onShowMovements}
      />
    );
    expect(screen.queryByTestId('inventory-table')).not.toBeInTheDocument();
    const card = screen.getByTestId('inventory-card');
    expect(within(card).getByText('Sugar')).toBeInTheDocument();
    expect(card).toHaveTextContent('Pantry');
    expect(card).toHaveTextContent('2.5 kg');
    expect(card).toHaveTextContent('3');
    expect(card).toHaveTextContent('Low stock');

    within(card).getByText('Movements').click();
    within(card).getByText('Adjust qty').click();
    within(card).getByText('Edit line').click();
    expect(onShowMovements).toHaveBeenCalledWith(data[0]);
    expect(onAdjust).toHaveBeenCalledWith(data[0]);
    expect(onEdit).toHaveBeenCalledWith(data[0]);
  });

  it('renders the table on desktop', () => {
    viewport = installViewport(1280);
    renderWithI18n(<InventoryStocksTable data={data} onEdit={jest.fn()} onAdjust={jest.fn()} onShowMovements={jest.fn()} />);
    expect(screen.getByTestId('inventory-table')).toBeInTheDocument();
    expect(screen.queryByTestId('inventory-card')).not.toBeInTheDocument();
  });
});
