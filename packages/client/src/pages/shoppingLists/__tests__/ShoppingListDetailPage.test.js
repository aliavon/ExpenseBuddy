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
  UPDATE_SHOPPING_LIST_MUTATION,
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
          isArchived: false,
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

  describe('archive and restore', () => {
    const makeList = isArchived => ({
      id: 'abc123',
      name: 'Picnic',
      familyId: 'f1',
      isArchived,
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
    });
    const listMock = isArchived => ({
      request: { query: GET_SHOPPING_LIST_QUERY, variables: { id: 'abc123' } },
      result: { data: { getShoppingList: makeList(isArchived) } },
    });
    const updateMock = isArchived => ({
      request: {
        query: UPDATE_SHOPPING_LIST_MUTATION,
        variables: { input: { id: 'abc123', isArchived } },
      },
      result: { data: { updateShoppingList: makeList(isArchived) } },
    });
    const renderPage = mocks =>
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

    it('archives an active list and shows the archived state', async () => {
      const update = jest.fn(() => ({
        data: { updateShoppingList: makeList(true) },
      }));
      const mocks = [
        listMock(false),
        { ...updateMock(true), result: update },
        listMock(true),
      ];
      renderPage(mocks);

      fireEvent.click(await screen.findByRole('button', { name: 'Archive' }));

      expect(
        await screen.findByTestId('shopping-list-archived-notice')
      ).toBeInTheDocument();
      expect(update).toHaveBeenCalledTimes(1);
      expect(
        await screen.findByRole('button', { name: 'Restore' })
      ).toBeInTheDocument();
    });

    it('restores an archived list', async () => {
      const update = jest.fn(() => ({
        data: { updateShoppingList: makeList(false) },
      }));
      const mocks = [
        listMock(true),
        { ...updateMock(false), result: update },
        listMock(false),
      ];
      renderPage(mocks);

      fireEvent.click(await screen.findByRole('button', { name: 'Restore' }));

      await waitFor(() => {
        expect(
          screen.queryByTestId('shopping-list-archived-notice')
        ).not.toBeInTheDocument();
      });
      expect(update).toHaveBeenCalledTimes(1);
      expect(
        await screen.findByRole('button', { name: 'Archive' })
      ).toBeInTheDocument();
    });

    it('disables checkboxes and add/populate buttons on an archived list', async () => {
      renderPage([listMock(true)]);

      expect(await screen.findByRole('checkbox')).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Add line' })).toBeDisabled();
      expect(
        screen.getByRole('button', { name: 'Fill from low stock' })
      ).toBeDisabled();
    });

    it('keeps them enabled on an active list', async () => {
      renderPage([listMock(false)]);

      expect(await screen.findByRole('checkbox')).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Add line' })).toBeEnabled();
    });
  });
});
