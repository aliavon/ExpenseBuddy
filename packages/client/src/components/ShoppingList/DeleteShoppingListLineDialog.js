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

import { DELETE_SHOPPING_LIST_ITEMS_MUTATION } from '../../gql/shoppingLists';

const DeleteShoppingListLineDialog = ({
  item,
  isOpen,
  onClose,
  refetch,
}) => {
  const { t } = useTranslation();
  const [deleteItems, { loading }] = useMutation(
    DELETE_SHOPPING_LIST_ITEMS_MUTATION,
    {
      onCompleted: () => {
        toaster.positive(t('shoppingLists.deleteLine.removed'), {});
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
      <ModalHeader>{t('shoppingLists.deleteLine.title')}</ModalHeader>
      <ModalBody>
        <ParagraphSmall>
          <Trans
            i18nKey="shoppingLists.deleteLine.message"
            values={{ name: item.nameSnapshot, quantity: item.quantity, unit: item.unit }}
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
          {t('shoppingLists.detail.remove')}
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
};

export default DeleteShoppingListLineDialog;
