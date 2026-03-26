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

import { POPULATE_SHOPPING_LIST_FROM_LOW_STOCK_MUTATION } from '../../gql/shoppingLists';

const PopulateFromLowStockModal = ({
  isOpen,
  onClose,
  refetch,
  shoppingListId,
}) => {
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
        toaster.positive('List updated from low stock', {});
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
      <ModalHeader>Fill from low stock</ModalHeader>
      <ModalBody>
        <ParagraphSmall marginBottom="scale500">
          Adds suggested quantities for items at or below their min threshold.
        </ParagraphSmall>
        <Checkbox
          checked={mergeExisting}
          onChange={e => setMergeExisting(e.target.checked)}
        >
          Merge with existing lines (same catalog item)
        </Checkbox>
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
          Populate
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default PopulateFromLowStockModal;
