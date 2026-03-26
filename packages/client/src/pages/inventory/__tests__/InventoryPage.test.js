import React from 'react';
import { render, screen } from '@testing-library/react';
import InventoryPage from '../InventoryPage';

describe('InventoryPage', () => {
  it('renders placeholder layout', () => {
    render(<InventoryPage />);
    expect(screen.getByTestId('inventory-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /inventory/i })).toBeInTheDocument();
    expect(screen.getByText(/stock levels and movements/i)).toBeInTheDocument();
  });
});
