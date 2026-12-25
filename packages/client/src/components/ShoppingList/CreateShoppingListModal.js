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
import { useTranslation } from 'react-i18next';

import { CREATE_SHOPPING_LIST_MUTATION } from '../../gql/shoppingLists';

const CreateShoppingListModal = ({
  isOpen,
  onClose,
  refetch,
  onCreated,
}) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');

  useEffect(() => {
    if (isOpen) {
      setName('');
    }
  }, [isOpen]);

  const [createList, { loading }] = useMutation(CREATE_SHOPPING_LIST_MUTATION, {
    onCompleted: data => {
      toaster.positive(t('shoppingLists.create.created'), {});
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
      toaster.negative(t('shoppingLists.create.nameRequired'), {});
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
      <ModalHeader>{t('shoppingLists.create.title')}</ModalHeader>
      <ModalBody>
        <FormControl label={t('shoppingLists.create.name')}>
          <Input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder={t('shoppingLists.create.namePlaceholder')}
          />
        </FormControl>
      </ModalBody>
      <ModalFooter>
        <Button
          kind="tertiary" onClick={onClose}
          size={BTN_SIZE.compact}>
          {t('common.cancel')}
        </Button>
        <Button
          onClick={handleSubmit}
          isLoading={loading}
          size={BTN_SIZE.compact}
        >
          {t('shoppingLists.create.create')}
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default CreateShoppingListModal;
