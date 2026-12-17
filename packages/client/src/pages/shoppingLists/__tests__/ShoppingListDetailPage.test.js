import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import routes from '../../../constants/routes';
import ShoppingListDetailPage from '../ShoppingListDetailPage';
import { GET_SHOPPING_LIST_QUERY } from '../../../gql/shoppingLists';

describe('ShoppingListDetailPage', () => {
  it('shows list name and line when query succeeds', async () => {
    const mocks = [
      {
        request: {
          query: GET_SHOPPING_LIST_QUERY,
          variables: { id: 'abc123' },
        },
        result: {
          data: {
            getShoppingList: {
              id: 'abc123',
              name: 'Picnic',
              familyId: 'f1',
              isArchived: false,
              updatedAt: '2024-01-02',
              createdBy: {
                id: 'u1',
                firstName: 'A',
                lastName: 'B',
                fullName: 'A B',
                middleName: '',
                email: 'a@b.com',
                isEmailVerified: true,
                isVerified: true,
                isActive: true,
                familyId: 'f1',
                roleInFamily: 'OWNER',
                lastLoginAt: null,
                createdAt: '2024-01-01',
                updatedAt: '2024-01-01',
              },
              items: [
                {
                  id: 'li1',
                  shoppingListId: 'abc123',
                  nameSnapshot: 'Juice',
                  quantity: 2,
                  unit: 'L',
                  priority: 'MEDIUM',
                  note: '',
                  checked: false,
                  source: 'MANUAL',
                  item: null,
                },
              ],
            },
          },
        },
      },
    ];

    render(
      <MemoryRouter initialEntries={['/shopping-lists/abc123']}>
        <MockedProvider mocks={mocks} addTypename={false}>
          <Routes>
            <Route
              path={routes.shoppingListDetail}
              element={<ShoppingListDetailPage />}
            />
          </Routes>
        </MockedProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Picnic')).toBeInTheDocument();
    });
    expect(screen.getByText(/juice/i)).toBeInTheDocument();
    expect(screen.getByTestId('shopping-list-detail-page')).toBeInTheDocument();
  });

  it('shows not found when list is null', async () => {
    const mocks = [
      {
        request: {
          query: GET_SHOPPING_LIST_QUERY,
          variables: { id: 'missing' },
        },
        result: { data: { getShoppingList: null } },
      },
    ];

    render(
      <MemoryRouter initialEntries={['/shopping-lists/missing']}>
        <MockedProvider mocks={mocks} addTypename={false}>
          <Routes>
            <Route
              path={routes.shoppingListDetail}
              element={<ShoppingListDetailPage />}
            />
          </Routes>
        </MockedProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('shopping-list-detail-missing')).toBeInTheDocument();
    });
  });
});
