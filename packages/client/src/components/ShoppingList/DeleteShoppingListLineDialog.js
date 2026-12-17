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

import { DELETE_SHOPPING_LIST_ITEMS_MUTATION } from '../../gql/shoppingLists';

const DeleteShoppingListLineDialog = ({
  item,
  isOpen,
  onClose,
  refetch,
}) => {
  const [deleteItems, { loading }] = useMutation(
    DELETE_SHOPPING_LIST_ITEMS_MUTATION,
    {
      onCompleted: () => {
        toaster.positive('Line removed', {});
        refetch();
        onClose();
      },
      onError: err => {
        toaster.negative(err.message, {});
      },
    }
  );

  const handleDelete = () => {
    if (!item?.id) {
      return;
    }
    deleteItems({ variables: { ids: [item.id] } });
  };

  if (!item) {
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
      <ModalHeader>Remove line?</ModalHeader>
      <ModalBody>
        <ParagraphSmall>
          Remove
          {' '}
          <strong>{item.nameSnapshot}</strong>
          {' '}
          (
          {item.quantity}
          {' '}
          {item.unit}
          ) from this list?
        </ParagraphSmall>
      </ModalBody>
      <ModalFooter>
        <ModalButton
          kind="tertiary" onClick={onClose}
          disabled={loading}>
          Cancel
        </ModalButton>
        <ModalButton onClick={handleDelete} isLoading={loading}>
          Remove
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default DeleteShoppingListLineDialog;
