import React, { useState, useEffect } from 'react';
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  SIZE,
} from 'baseui/modal';
import { Button, SIZE as BTN_SIZE } from 'baseui/button';
import { Input } from 'baseui/input';
import { FormControl } from 'baseui/form-control';
import { useMutation } from '@apollo/client';
import { toaster } from 'baseui/toast';

import { CREATE_SHOPPING_LIST_MUTATION } from '../../gql/shoppingLists';

const CreateShoppingListModal = ({
  isOpen,
  onClose,
  refetch,
  onCreated,
}) => {
  const [name, setName] = useState('');

  useEffect(() => {
    if (isOpen) {
      setName('');
    }
  }, [isOpen]);

  const [createList, { loading }] = useMutation(CREATE_SHOPPING_LIST_MUTATION, {
    onCompleted: data => {
      toaster.positive('Shopping list created', {});
      refetch();
      if (onCreated && data?.createShoppingList?.id) {
        onCreated(data.createShoppingList.id);
      }
      onClose();
    },
    onError: err => {
      toaster.negative(err.message, {});
    },
  });

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toaster.negative('Name is required', {});
      return;
    }
    createList({
      variables: { input: { name: trimmed } },
    });
  };

  return (
    <Modal
      onClose={onClose}
      isOpen={isOpen}
      size={SIZE.default}
      closeable
      autoFocus={false}
      animate
    >
      <ModalHeader>New shopping list</ModalHeader>
      <ModalBody>
        <FormControl label="Name">
          <Input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="e.g. Weekly groceries"
          />
        </FormControl>
      </ModalBody>
      <ModalFooter>
        <Button
          kind="tertiary" onClick={onClose}
          size={BTN_SIZE.compact}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          isLoading={loading}
          size={BTN_SIZE.compact}
        >
          Create
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default CreateShoppingListModal;
