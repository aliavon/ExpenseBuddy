import React, { useState, useEffect } from 'react';
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  SIZE,
} from 'baseui/modal';
import { Button, SIZE as BTN_SIZE } from 'baseui/button';
import { Checkbox } from 'baseui/checkbox';
import { ParagraphSmall } from 'baseui/typography';
import { useMutation } from '@apollo/client';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';

import { POPULATE_SHOPPING_LIST_FROM_LOW_STOCK_MUTATION } from '../../gql/shoppingLists';

const PopulateFromLowStockModal = ({
  isOpen,
  onClose,
  refetch,
  shoppingListId,
}) => {
  const { t } = useTranslation();
  const [mergeExisting, setMergeExisting] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setMergeExisting(true);
    }
  }, [isOpen]);

  const [populate, { loading }] = useMutation(
    POPULATE_SHOPPING_LIST_FROM_LOW_STOCK_MUTATION,
    {
      onCompleted: () => {
        toaster.positive(t('shoppingLists.populate.done'), {});
        refetch();
        onClose();
      },
      onError: err => {
        toaster.negative(err.message, {});
      },
    }
  );

  const handleSubmit = () => {
    populate({
      variables: {
        input: {
          shoppingListId,
          mergeExisting,
        },
      },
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
      <ModalHeader>{t('shoppingLists.populate.title')}</ModalHeader>
      <ModalBody>
        <ParagraphSmall marginBottom="scale500">
          {t('shoppingLists.populate.description')}
        </ParagraphSmall>
        <Checkbox
          checked={mergeExisting}
          onChange={e => setMergeExisting(e.target.checked)}
        >
          {t('shoppingLists.populate.merge')}
        </Checkbox>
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
          {t('shoppingLists.populate.submit')}
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default PopulateFromLowStockModal;
