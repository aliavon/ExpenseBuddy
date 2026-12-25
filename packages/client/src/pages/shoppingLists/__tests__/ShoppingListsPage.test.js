import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import ShoppingListsPage from '../ShoppingListsPage';
import { GET_SHOPPING_LISTS_OVERVIEW_QUERY } from '../../../gql/shoppingLists';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

describe('ShoppingListsPage', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });

  it('loads and shows list cards', async () => {
    const mocks = [
      {
        request: { query: GET_SHOPPING_LISTS_OVERVIEW_QUERY },
        variableMatcher: () => true,
        result: {
          data: {
            getShoppingLists: [
              {
                id: 'l1',
                name: 'Weekly',
                familyId: 'f1',
                isArchived: false,
                updatedAt: '2024-01-01',
                createdBy: { id: 'u1', fullName: 'A B' },
              },
            ],
          },
        },
      },
    ];

    render(
      <MemoryRouter>
        <MockedProvider mocks={mocks} addTypename={false}>
          <ShoppingListsPage />
        </MockedProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('shopping-lists-page')).toBeInTheDocument();
    });
    expect(screen.getByText('Weekly')).toBeInTheDocument();
    expect(screen.getByText('Updated 1/1/2024')).toBeInTheDocument();
  });
});
