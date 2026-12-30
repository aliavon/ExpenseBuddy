import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { toaster } from 'baseui/toast';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import DeleteShoppingListDialog from '../DeleteShoppingListDialog';
import DeleteShoppingListLineDialog from '../DeleteShoppingListLineDialog';
import {
  DELETE_SHOPPING_LIST_MUTATION,
  DELETE_SHOPPING_LIST_ITEMS_MUTATION,
  GET_SHOPPING_LISTS_OVERVIEW_QUERY,
} from '../../../gql/shoppingLists';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn() },
}));

const overviewMock = {
  request: { query: GET_SHOPPING_LISTS_OVERVIEW_QUERY },
  result: { data: { shoppingLists: [] } },
};

function render(ui, mocks) {
  return renderWithI18n(
    <MockedProvider mocks={mocks} addTypename={false}>
      {ui}
    </MockedProvider>
  );
}

describe('DeleteShoppingListDialog', () => {
  const list = { id: 'l1', name: 'Weekly' };
  const deleteMock = (result) => ({
    request: { query: DELETE_SHOPPING_LIST_MUTATION, variables: { id: 'l1' } },
    ...result,
  });

  beforeEach(() => jest.clearAllMocks());

  it('names the list and deletes it on confirm', async () => {
    const onClose = jest.fn();
    const refetch = jest.fn();
    const onDeleted = jest.fn();
    render(
      <DeleteShoppingListDialog
        list={list} isOpen onClose={onClose}
        refetch={refetch} onDeleted={onDeleted} />,
      [deleteMock({ result: { data: { deleteShoppingList: true } } }), overviewMock]
    );

    expect(screen.getByText('Weekly').tagName).toBe('STRONG');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(refetch).toHaveBeenCalled();
    expect(onDeleted).toHaveBeenCalled();
    expect(toaster.positive).toHaveBeenCalledWith('List deleted', {});
  });

  it('shows the server error and stays open', async () => {
    const onClose = jest.fn();
    render(
      <DeleteShoppingListDialog list={list} isOpen onClose={onClose} refetch={jest.fn()} />,
      [deleteMock({ error: new Error('Not allowed') })]
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(toaster.negative).toHaveBeenCalledWith('Not allowed', {}));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('deletes without an onDeleted handler', async () => {
    const onClose = jest.fn();
    render(
      <DeleteShoppingListDialog list={list} isOpen onClose={onClose} refetch={jest.fn()} />,
      [deleteMock({ result: { data: { deleteShoppingList: true } } }), overviewMock]
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('does nothing for a list without an id and closes on cancel', () => {
    const onClose = jest.fn();
    render(
      <DeleteShoppingListDialog list={{ name: 'Draft' }} isOpen onClose={onClose} refetch={jest.fn()} />,
      []
    );

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(toaster.positive).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('renders nothing without a list', () => {
    render(<DeleteShoppingListDialog list={null} isOpen onClose={jest.fn()} refetch={jest.fn()} />, []);
    expect(screen.queryByText('Delete shopping list?')).toBeNull();
  });
});

describe('DeleteShoppingListLineDialog', () => {
  const item = { id: 'i1', nameSnapshot: 'Milk', quantity: 3, unit: 'L' };
  const deleteMock = (result) => ({
    request: { query: DELETE_SHOPPING_LIST_ITEMS_MUTATION, variables: { ids: ['i1'] } },
    ...result,
  });

  beforeEach(() => jest.clearAllMocks());

  it('names the line and removes it on confirm', async () => {
    const onClose = jest.fn();
    const refetch = jest.fn();
    render(
      <DeleteShoppingListLineDialog item={item} isOpen onClose={onClose} refetch={refetch} />,
      [deleteMock({ result: { data: { deleteShoppingListItems: true } } })]
    );

    expect(screen.getByText('Milk').tagName).toBe('STRONG');
    expect(screen.getByText(/\(3 L\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(refetch).toHaveBeenCalled();
    expect(toaster.positive).toHaveBeenCalledWith('Line removed', {});
  });

  it('shows the server error and stays open', async () => {
    const onClose = jest.fn();
    render(
      <DeleteShoppingListLineDialog item={item} isOpen onClose={onClose} refetch={jest.fn()} />,
      [deleteMock({ error: new Error('Shopping list is archived') })]
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() =>
      expect(toaster.negative).toHaveBeenCalledWith('Shopping list is archived', {})
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does nothing for a line without an id and closes on cancel', () => {
    const onClose = jest.fn();
    render(
      <DeleteShoppingListLineDialog
        item={{ nameSnapshot: 'Bread', quantity: 1, unit: 'pcs' }}
        isOpen onClose={onClose} refetch={jest.fn()} />,
      []
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(toaster.positive).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('renders nothing without a line', () => {
    render(<DeleteShoppingListLineDialog item={null} isOpen onClose={jest.fn()} refetch={jest.fn()} />, []);
    expect(screen.queryByText('Remove line?')).toBeNull();
  });
});
