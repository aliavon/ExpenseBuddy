import React from 'react';
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalButton,
  SIZE,
} from 'baseui/modal';
import { ParagraphSmall } from 'baseui/typography';
import { useMutation } from '@apollo/client';
import { toaster } from 'baseui/toast';

import {
  DELETE_SHOPPING_LIST_MUTATION,
  GET_SHOPPING_LISTS_OVERVIEW_QUERY,
} from '../../gql/shoppingLists';

const DeleteShoppingListDialog = ({
  list,
  isOpen,
  onClose,
  refetch,
  onDeleted,
}) => {
  const [deleteList, { loading }] = useMutation(DELETE_SHOPPING_LIST_MUTATION, {
    refetchQueries: [{ query: GET_SHOPPING_LISTS_OVERVIEW_QUERY }],
    awaitRefetchQueries: true,
    onCompleted: () => {
      toaster.positive('List deleted', {});
      refetch();
      if (onDeleted) {
        onDeleted();
      }
      onClose();
    },
    onError: err => {
      toaster.negative(err.message, {});
    },
  });

  const handleDelete = () => {
    if (!list?.id) {
      return;
    }
    deleteList({ variables: { id: list.id } });
  };

  if (!list) {
    return null;
  }

  return (
    <Modal
      onClose={onClose}
      isOpen={isOpen}
      size={SIZE.default}
      closeable
      animate
    >
      <ModalHeader>Delete shopping list?</ModalHeader>
      <ModalBody>
        <ParagraphSmall>
          This will remove
          {' '}
          <strong>{list.name}</strong>
          {' '}
          and all its lines. This cannot be undone.
        </ParagraphSmall>
      </ModalBody>
      <ModalFooter>
        <ModalButton
          kind="tertiary" onClick={onClose}
          disabled={loading}>
          Cancel
        </ModalButton>
        <ModalButton onClick={handleDelete} isLoading={loading}>
          Delete
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default DeleteShoppingListDialog;
