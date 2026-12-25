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
import { Trans, useTranslation } from 'react-i18next';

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
  const { t } = useTranslation();
  const [deleteList, { loading }] = useMutation(DELETE_SHOPPING_LIST_MUTATION, {
    refetchQueries: [{ query: GET_SHOPPING_LISTS_OVERVIEW_QUERY }],
    awaitRefetchQueries: true,
    onCompleted: () => {
      toaster.positive(t('shoppingLists.deleteList.deleted'), {});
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
      <ModalHeader>{t('shoppingLists.deleteList.title')}</ModalHeader>
      <ModalBody>
        <ParagraphSmall>
          <Trans
            i18nKey="shoppingLists.deleteList.message"
            values={{ name: list.name }}
            components={{ bold: <strong /> }}
          />
        </ParagraphSmall>
      </ModalBody>
      <ModalFooter>
        <ModalButton
          kind="tertiary" onClick={onClose}
          disabled={loading}>
          {t('common.cancel')}
        </ModalButton>
        <ModalButton onClick={handleDelete} isLoading={loading}>
          {t('common.delete')}
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default DeleteShoppingListDialog;
