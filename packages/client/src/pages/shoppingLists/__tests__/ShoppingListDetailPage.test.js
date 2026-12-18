import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MockedProvider, MockLink } from '@apollo/client/testing';
import { from } from '@apollo/client';
import { GraphQLError } from 'graphql';
import { toaster } from 'baseui/toast';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import routes from '../../../constants/routes';
import ShoppingListDetailPage from '../ShoppingListDetailPage';
import authLink from '../../../apollo/authLink';
import {
  GET_SHOPPING_LIST_QUERY,
  UPDATE_SHOPPING_LIST_ITEMS_MUTATION,
} from '../../../gql/shoppingLists';

jest.mock('baseui/toast', () => ({
  toaster: { negative: jest.fn(), warning: jest.fn(), positive: jest.fn() },
}));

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

  it('shows exactly one toast when ticking a line is rejected', async () => {
    const listResult = {
      data: {
        getShoppingList: {
          id: 'abc123',
          name: 'Picnic',
          familyId: 'f1',
          isArchived: true,
          updatedAt: '2024-01-02',
          createdBy: null,
          items: [
            {
              id: 'li1',
              shoppingListId: 'abc123',
              nameSnapshot: 'Milk',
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
    };
    const mocks = [
      {
        request: { query: GET_SHOPPING_LIST_QUERY, variables: { id: 'abc123' } },
        result: listResult,
      },
      {
        request: {
          query: UPDATE_SHOPPING_LIST_ITEMS_MUTATION,
          variables: { updates: [{ id: 'li1', checked: true }] },
        },
        result: {
          errors: [
            new GraphQLError('Shopping list is archived', {
              extensions: { code: 'SHOPPING_LIST_ARCHIVED' },
            }),
          ],
        },
      },
    ];
    // The app's real error link sits in front of the mocked server
    const link = from([authLink, new MockLink(mocks, false)]);
    toaster.negative.mockClear();

    render(
      <MemoryRouter initialEntries={['/shopping-lists/abc123']}>
        <MockedProvider link={link} addTypename={false}>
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
      expect(screen.getByText(/milk/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('checkbox'));

    await waitFor(() => {
      expect(toaster.negative).toHaveBeenCalled();
    });
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(toaster.negative).toHaveBeenCalledTimes(1);
    expect(toaster.negative.mock.calls[0][0]).toBe('Shopping list is archived');
  });
});
