import React from 'react';
import { render, screen } from '@testing-library/react';
import ShoppingListsPage from '../ShoppingListsPage';

describe('ShoppingListsPage', () => {
  it('renders placeholder layout', () => {
    render(<ShoppingListsPage />);
    expect(screen.getByTestId('shopping-lists-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /shopping lists/i })).toBeInTheDocument();
  });
});
