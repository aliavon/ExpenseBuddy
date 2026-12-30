import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { toaster } from 'baseui/toast';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import CreateShoppingListModal from '../CreateShoppingListModal';
import { CREATE_SHOPPING_LIST_MUTATION } from '../../../gql/shoppingLists';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn() },
}));

const createdList = {
  id: 'l1',
  name: 'Weekly',
  familyId: 'f1',
  isArchived: false,
  updatedAt: '2026-01-01T00:00:00.000Z',
  createdBy: null,
  items: [],
};

const createMock = (name, result) => ({
  request: { query: CREATE_SHOPPING_LIST_MUTATION, variables: { input: { name } } },
  ...result,
});

function renderModal(mocks, props = {}) {
  const handlers = { onClose: jest.fn(), refetch: jest.fn(), onCreated: jest.fn(), ...props };
  renderWithI18n(
    <MockedProvider mocks={mocks} addTypename={false}>
      <CreateShoppingListModal isOpen {...handlers} />
    </MockedProvider>
  );
  return handlers;
}

describe('CreateShoppingListModal', () => {
  beforeEach(() => jest.clearAllMocks());

  it('creates a list with the trimmed name and reports the new id', async () => {
    const handlers = renderModal([
      createMock('Weekly', { result: { data: { createShoppingList: createdList } } }),
    ]);

    fireEvent.change(screen.getByPlaceholderText('e.g. Weekly groceries'), {
      target: { value: '  Weekly  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(handlers.onClose).toHaveBeenCalled());
    expect(handlers.refetch).toHaveBeenCalled();
    expect(handlers.onCreated).toHaveBeenCalledWith('l1');
    expect(toaster.positive).toHaveBeenCalledWith('Shopping list created', {});
  });

  it('refuses an empty name without calling the server', () => {
    const handlers = renderModal([]);

    fireEvent.change(screen.getByPlaceholderText('e.g. Weekly groceries'), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect(toaster.negative).toHaveBeenCalledWith('Name is required', {});
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it('shows the server error and keeps the modal open', async () => {
    const handlers = renderModal([
      createMock('Weekly', { error: new Error('Server down') }),
    ]);

    fireEvent.change(screen.getByPlaceholderText('e.g. Weekly groceries'), {
      target: { value: 'Weekly' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(toaster.negative).toHaveBeenCalledWith('Server down', {}));
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it('works without an onCreated handler', async () => {
    const handlers = renderModal(
      [createMock('Weekly', { result: { data: { createShoppingList: createdList } } })],
      { onCreated: undefined }
    );

    fireEvent.change(screen.getByPlaceholderText('e.g. Weekly groceries'), {
      target: { value: 'Weekly' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(handlers.onClose).toHaveBeenCalled());
  });

  it('closes on cancel', () => {
    const handlers = renderModal([]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(handlers.onClose).toHaveBeenCalled();
  });
});
