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
import { useMutation, useQuery } from '@apollo/client';
import { toaster } from 'baseui/toast';
import { ParagraphSmall } from 'baseui/typography';
import { Trans, useTranslation } from 'react-i18next';

import { GET_ITEMS_QUERY } from '../../gql/item';
import { UPSERT_INVENTORY_STOCK_MUTATION } from '../../gql/inventory';

const UpsertInventoryModal = ({ isOpen, onClose, refetch, initialStock }) => {
  const { t } = useTranslation();
  const isEdit = Boolean(initialStock);
  const { data: itemsData, loading: itemsLoading } = useQuery(GET_ITEMS_QUERY, {
    skip: !isOpen || isEdit,
    fetchPolicy: 'cache-and-network',
  });

  const [itemSelection, setItemSelection] = useState([]);
  const [unit, setUnit] = useState('');
  const [minThreshold, setMinThreshold] = useState('0');
  const [currentQuantity, setCurrentQuantity] = useState('');

  const itemOptions = useMemo(
    () =>
      (itemsData?.items || []).map(i => ({
        id: i.id,
        label: `${i.name} (${i.category || '—'})`,
      })),
    [itemsData]
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    if (initialStock) {
      setItemSelection([]);
      setUnit(initialStock.unit || '');
      setMinThreshold(String(initialStock.minThreshold ?? 0));
      setCurrentQuantity(
        initialStock.currentQuantity != null
          ? String(initialStock.currentQuantity)
          : ''
      );
    } else {
      setItemSelection([]);
      setUnit('');
      setMinThreshold('0');
      setCurrentQuantity('');
    }
  }, [isOpen, initialStock]);

  const [upsertStock, { loading }] = useMutation(UPSERT_INVENTORY_STOCK_MUTATION, {
    onCompleted: () => {
      toaster.positive(
        isEdit ? t('inventory.upsert.updated') : t('inventory.upsert.added'),
        {}
      );
      refetch();
      onClose();
    },
    onError: err => {
      toaster.negative(err.message, {});
    },
  });

  const handleSubmit = () => {
    const itemId = isEdit
      ? initialStock.item.id
      : itemSelection[0]?.id;
    if (!itemId) {
      toaster.negative(t('inventory.upsert.itemRequired'), {});
      return;
    }
    if (!unit.trim()) {
      toaster.negative(t('inventory.upsert.unitRequired'), {});
      return;
    }
    const minNum = Number.parseFloat(minThreshold);
    if (Number.isNaN(minNum) || minNum < 0) {
      toaster.negative(t('inventory.upsert.thresholdInvalid'), {});
      return;
    }
    const input = {
      itemId,
      unit: unit.trim(),
      minThreshold: minNum,
    };
    if (currentQuantity.trim() !== '') {
      const q = Number.parseFloat(currentQuantity);
      if (Number.isNaN(q)) {
        toaster.negative(t('inventory.upsert.quantityInvalid'), {});
        return;
      }
      input.currentQuantity = q;
    }
    upsertStock({ variables: { input } });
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
      <ModalHeader>
        {isEdit ? t('inventory.upsert.titleEdit') : t('inventory.upsert.titleAdd')}
      </ModalHeader>
      <ModalBody>
        {isEdit ? (
          <ParagraphSmall marginBottom="scale500">
            <Trans
              i18nKey="inventory.upsert.itemLabel"
              values={{ name: initialStock.item.name, category: initialStock.item.category || '—' }}
              components={{ bold: <strong /> }}
            />
          </ParagraphSmall>
        ) : (
          <FormControl label={t('inventory.upsert.item')} caption={t('inventory.upsert.itemCaption')}>
            <Select
              options={itemOptions}
              value={itemSelection}
              onChange={p => setItemSelection(p.value || [])}
              placeholder={t('inventory.upsert.itemPlaceholder')}
              isLoading={itemsLoading}
              clearable={false}
            />
          </FormControl>
        )}
        <FormControl label={t('inventory.upsert.unit')}>
          <Input
            value={unit}
            onChange={e => setUnit(e.target.value)}
            placeholder={t('inventory.upsert.unitPlaceholder')}
          />
        </FormControl>
        <FormControl label={t('inventory.upsert.threshold')}>
          <Input
            value={minThreshold}
            onChange={e => setMinThreshold(e.target.value)}
            type="number"
          />
        </FormControl>
        <FormControl
          label={t('inventory.upsert.quantity')}
          caption={t('inventory.upsert.quantityCaption')}
        >
          <Input
            value={currentQuantity}
            onChange={e => setCurrentQuantity(e.target.value)}
            type="number"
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
          {t('common.save')}
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default UpsertInventoryModal;
