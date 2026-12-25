import React from 'react';
import { render, screen } from '@testing-library/react';

import FormattedNumberColumn from '../formatted-number-column';

describe('FormattedNumberColumn', () => {
  const column = FormattedNumberColumn({
    title: 'Price',
    mapDataToValue: row => row.price,
    formatValue: value => `<${value}>`,
  });

  it('maps the row value and sorts numerically', () => {
    expect(column.mapDataToValue({ price: 5 })).toBe(5);
    expect([10, 9, 100].sort(column.sortFn)).toEqual([9, 10, 100]);
  });

  it('renders the cell through the given formatter', () => {
    const Cell = column.renderCell;
    render(<Cell value={12345.5} />);
    expect(screen.getByText('<12345.5>')).toBeInTheDocument();
  });
});
