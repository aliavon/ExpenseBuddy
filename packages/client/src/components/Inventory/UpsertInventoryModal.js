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

import { GET_ITEMS_QUERY } from '../../gql/item';
import { UPSERT_INVENTORY_STOCK_MUTATION } from '../../gql/inventory';

const UpsertInventoryModal = ({ isOpen, onClose, refetch, initialStock }) => {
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
        isEdit ? 'Inventory updated' : 'Inventory line added',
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
      toaster.negative('Select an item', {});
      return;
    }
    if (!unit.trim()) {
      toaster.negative('Unit is required', {});
      return;
    }
    const minNum = Number.parseFloat(minThreshold);
    if (Number.isNaN(minNum) || minNum < 0) {
      toaster.negative('Min threshold must be a number ≥ 0', {});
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
        toaster.negative('Current quantity must be a number', {});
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
        {isEdit ? 'Edit inventory line' : 'Add inventory line'}
      </ModalHeader>
      <ModalBody>
        {isEdit ? (
          <ParagraphSmall marginBottom="scale500">
            Item:
            {' '}
            <strong>{initialStock.item.name}</strong>
            {' '}
            (
            {initialStock.item.category || '—'}
            )
          </ParagraphSmall>
        ) : (
          <FormControl label="Item" caption="Pick a catalog item for this family">
            <Select
              options={itemOptions}
              value={itemSelection}
              onChange={p => setItemSelection(p.value || [])}
              placeholder="Select item"
              isLoading={itemsLoading}
              clearable={false}
            />
          </FormControl>
        )}
        <FormControl label="Unit">
          <Input
            value={unit}
            onChange={e => setUnit(e.target.value)}
            placeholder="e.g. kg, pcs"
          />
        </FormControl>
        <FormControl label="Low-stock threshold (min)">
          <Input
            value={minThreshold}
            onChange={e => setMinThreshold(e.target.value)}
            type="number"
          />
        </FormControl>
        <FormControl
          label="Current quantity (optional)"
          caption="Leave empty to keep existing when editing, or start at 0 for new lines"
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
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          isLoading={loading}
          size={BTN_SIZE.compact}
        >
          Save
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default UpsertInventoryModal;
