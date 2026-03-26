import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import routes from '../../../constants/routes';
import ShoppingListDetailPage from '../ShoppingListDetailPage';

describe('ShoppingListDetailPage', () => {
  it('shows list id from route params', () => {
    render(
      <MemoryRouter initialEntries={['/shopping-lists/abc123']}>
        <Routes>
          <Route
            path={routes.shoppingListDetail}
            element={<ShoppingListDetailPage />}
          />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByTestId('shopping-list-detail-page')).toBeInTheDocument();
    expect(screen.getByText(/abc123/)).toBeInTheDocument();
  });
});
