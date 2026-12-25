import React, { useEffect, useMemo, useState } from 'react';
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
import { useTranslation } from 'react-i18next';

import { ADJUST_INVENTORY_REASON_OPTIONS } from '../../constants/inventoryReasons';
import { ADJUST_INVENTORY_QUANTITY_MUTATION } from '../../gql/inventory';

const AdjustQuantityModal = ({ isOpen, onClose, refetch, stock }) => {
  const { t } = useTranslation();
  const reasonOptions = useMemo(
    () => ADJUST_INVENTORY_REASON_OPTIONS.map(({ id, labelKey }) => ({ id, label: t(labelKey) })),
    [t]
  );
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
      toaster.positive(t('inventory.adjust.adjusted'), {});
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
      toaster.negative(t('inventory.adjust.deltaInvalid'), {});
      return;
    }
    const reasonVal = reason[0]?.id;
    if (!reasonVal) {
      toaster.negative(t('inventory.adjust.reasonRequired'), {});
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
      <ModalHeader>{t('inventory.adjust.title')}</ModalHeader>
      <ModalBody>
        <ParagraphSmall marginBottom="scale400">
          {t('inventory.adjust.current', {
            name: stock.item.name,
            quantity: stock.currentQuantity,
            unit: stock.unit,
          })}
        </ParagraphSmall>
        <FormControl
          label={t('inventory.adjust.delta')}
          caption={t('inventory.adjust.deltaCaption')}
        >
          <Input
            value={delta}
            onChange={e => setDelta(e.target.value)}
            type="number"
          />
        </FormControl>
        <FormControl label={t('inventory.adjust.reason')}>
          <Select
            options={reasonOptions}
            value={reason}
            onChange={p => setReason(p.value || [])}
            placeholder={t('inventory.adjust.reason')}
            clearable={false}
          />
        </FormControl>
        <FormControl label={t('inventory.adjust.note')}>
          <Input value={note} onChange={e => setNote(e.target.value)} />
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
          {t('inventory.adjust.apply')}
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default AdjustQuantityModal;
