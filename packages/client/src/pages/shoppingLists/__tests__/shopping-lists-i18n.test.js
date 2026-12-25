import React from 'react';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toaster } from 'baseui/toast';

import i18n from '../../../i18n';
import routes from '../../../constants/routes';
import ShoppingListDetailPage from '../ShoppingListDetailPage';
import {
  GET_SHOPPING_LIST_QUERY,
  UPDATE_SHOPPING_LIST_MUTATION,
  UPDATE_SHOPPING_LIST_ITEMS_MUTATION,
} from '../../../gql/shoppingLists';
import { SHOPPING_LIST_PRIORITY_OPTIONS } from '../../../constants/shoppingListPriorities';
import { errorHandlerFn } from '../../../apollo/authLink';
import { installViewport } from '../../../test-utils/mock-viewport';

jest.mock('baseui/toast', () => ({
  toaster: { negative: jest.fn(), warning: jest.fn(), positive: jest.fn() },
}));

const buildList = isArchived => ({
  id: 'l1',
  name: 'Picnic',
  familyId: 'f1',
  isArchived,
  updatedAt: '2024-01-02',
  createdBy: null,
  items: [
    {
      id: 'li1',
      shoppingListId: 'l1',
      nameSnapshot: 'Juice',
      quantity: 2,
      unit: 'L',
      priority: 'HIGH',
      note: '',
      checked: false,
      source: 'MANUAL',
      item: null,
    },
  ],
});

const renderPage = mocks =>
  render(
    <MemoryRouter initialEntries={['/shopping-lists/l1']}>
      <MockedProvider mocks={mocks} addTypename={false}>
        <Routes>
          <Route path={routes.shoppingListDetail} element={<ShoppingListDetailPage />} />
        </Routes>
      </MockedProvider>
    </MemoryRouter>
  );

describe('shopping lists in Polish', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await act(async () => {
      await i18n.changeLanguage('pl');
    });
  });

  afterAll(async () => {
    await i18n.changeLanguage('en');
  });

  it('translates the detail page, archive control and priority label', async () => {
    renderPage([
      {
        request: { query: GET_SHOPPING_LIST_QUERY, variables: { id: 'l1' } },
        result: { data: { getShoppingList: buildList(false) } },
      },
    ]);
    await waitFor(() => expect(screen.getByText('Picnic')).toBeInTheDocument());
    expect(screen.getByText('Dodaj pozycję')).toBeInTheDocument();
    expect(screen.getByText('Archiwizuj')).toBeInTheDocument();
    expect(screen.getByText('← Wszystkie listy')).toBeInTheDocument();
    expect(screen.getByText(/Wysoki/)).toBeInTheDocument();
  });

  it('shows the restore control and notice for an archived list', async () => {
    renderPage([
      {
        request: { query: GET_SHOPPING_LIST_QUERY, variables: { id: 'l1' } },
        result: { data: { getShoppingList: buildList(true) } },
      },
    ]);
    await waitFor(() => expect(screen.getByText('Przywróć')).toBeInTheDocument());
    expect(screen.getByTestId('shopping-list-archived-notice')).toHaveTextContent(
      'zarchiwizowana'
    );
  });

  it('keeps stable priority codes while labels are translated', () => {
    expect(SHOPPING_LIST_PRIORITY_OPTIONS.map(o => o.id)).toEqual(['LOW', 'MEDIUM', 'HIGH']);
    expect(['LOW', 'MEDIUM', 'HIGH'].map(c => i18n.t(`shoppingLists.priorities.${c}`))).toEqual([
      'Niski',
      'Średni',
      'Wysoki',
    ]);
  });

  it('sends the unchanged archive payload', async () => {
    const updateMock = jest.fn(() => ({ data: { updateShoppingList: buildList(true) } }));
    renderPage([
      {
        request: { query: GET_SHOPPING_LIST_QUERY, variables: { id: 'l1' } },
        result: { data: { getShoppingList: buildList(false) } },
      },
      {
        request: {
          query: UPDATE_SHOPPING_LIST_MUTATION,
          variables: { input: { id: 'l1', isArchived: true } },
        },
        result: updateMock,
      },
      {
        request: { query: GET_SHOPPING_LIST_QUERY, variables: { id: 'l1' } },
        result: { data: { getShoppingList: buildList(true) } },
      },
    ]);
    await waitFor(() => expect(screen.getByText('Archiwizuj')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Archiwizuj'));
    await waitFor(() => expect(updateMock).toHaveBeenCalled());
  });

  it('translates the global error toast', () => {
    errorHandlerFn({
      graphQLErrors: [{ message: 'x', extensions: { code: 'FORBIDDEN' } }],
      operation: { operationName: UPDATE_SHOPPING_LIST_ITEMS_MUTATION.definitions[0].name.value },
    });
    expect(toaster.negative).toHaveBeenCalledTimes(1);
    expect(toaster.negative).toHaveBeenCalledWith(
      'Odmowa dostępu. Nie masz uprawnień do tej czynności.',
      expect.any(Object)
    );
  });
});

describe('shopping list detail layout by breakpoint', () => {
  let viewport;
  beforeEach(async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });
  afterEach(() => viewport.remove());

  const mocks = () => [
    {
      request: { query: GET_SHOPPING_LIST_QUERY, variables: { id: 'l1' } },
      result: { data: { getShoppingList: buildList(false) } },
    },
  ];

  it('uses tall stacked rows on mobile', async () => {
    viewport = installViewport(375);
    const { container } = renderPage(mocks());
    await waitFor(() => expect(screen.getByText('Picnic')).toBeInTheDocument());
    expect(container.querySelector('li').getAttribute('data-layout')).toBe('compact');
    expect(container.querySelector('li').style.flexDirection).toBe('column');
    expect(screen.getByText(/Juice/)).toBeInTheDocument();
  });

  it('keeps the single-line row on desktop', async () => {
    viewport = installViewport(1280);
    const { container } = renderPage(mocks());
    await waitFor(() => expect(screen.getByText('Picnic')).toBeInTheDocument());
    expect(container.querySelector('li').getAttribute('data-layout')).toBe('row');
    expect(container.querySelector('li').style.flexDirection).toBe('row');
  });
});
