import React, { useEffect, useState } from 'react';
import {
  Modal,
  ModalHeader,
  ModalBody,
  ModalFooter,
  SIZE,
} from 'baseui/modal';
import { Button, SIZE as BTN_SIZE } from 'baseui/button';
import { Input } from 'baseui/input';
import { Select } from 'baseui/select';
import { FormControl } from 'baseui/form-control';
import { useMutation } from '@apollo/client';
import { toaster } from 'baseui/toast';
import { ParagraphSmall } from 'baseui/typography';

import { ADJUST_INVENTORY_REASON_OPTIONS } from '../../constants/inventoryReasons';
import { ADJUST_INVENTORY_QUANTITY_MUTATION } from '../../gql/inventory';

const AdjustQuantityModal = ({ isOpen, onClose, refetch, stock }) => {
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState([]);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDelta('');
      setReason([]);
      setNote('');
    }
  }, [isOpen, stock]);

  const [adjust, { loading }] = useMutation(ADJUST_INVENTORY_QUANTITY_MUTATION, {
    onCompleted: () => {
      toaster.positive('Quantity adjusted', {});
      refetch();
      onClose();
    },
    onError: err => {
      toaster.negative(err.message, {});
    },
  });

  const handleSubmit = () => {
    if (!stock) {
      return;
    }
    const d = Number.parseFloat(delta, 10);
    if (Number.isNaN(d) || d === 0) {
      toaster.negative('Enter a non-zero delta (e.g. -1 or 2)', {});
      return;
    }
    const reasonVal = reason[0]?.id;
    if (!reasonVal) {
      toaster.negative('Select a reason', {});
      return;
    }
    adjust({
      variables: {
        input: {
          itemId: stock.item.id,
          delta: d,
          reason: reasonVal,
          note: note.trim() || '',
        },
      },
    });
  };

  if (!stock) {
    return null;
  }

  return (
    <Modal
      onClose={onClose}
      isOpen={isOpen}
      size={SIZE.default}
      closeable
      autoFocus={false}
      animate
    >
      <ModalHeader>Adjust quantity</ModalHeader>
      <ModalBody>
        <ParagraphSmall marginBottom="scale400">
          {stock.item.name}
          {' · '}
          current:
          {' '}
          {stock.currentQuantity}
          {' '}
          {stock.unit}
        </ParagraphSmall>
        <FormControl
          label="Delta"
          caption="Positive adds stock, negative removes (e.g. consumption)"
        >
          <Input
            value={delta}
            onChange={e => setDelta(e.target.value)}
            type="number"
          />
        </FormControl>
        <FormControl label="Reason">
          <Select
            options={ADJUST_INVENTORY_REASON_OPTIONS}
            value={reason}
            onChange={p => setReason(p.value || [])}
            placeholder="Reason"
            clearable={false}
          />
        </FormControl>
        <FormControl label="Note (optional)">
          <Input value={note} onChange={e => setNote(e.target.value)} />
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
          Apply
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default AdjustQuantityModal;
