import React, { useState, useEffect, useMemo } from 'react';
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

import { GET_ITEMS_QUERY } from '../../gql/item';
import { ADD_SHOPPING_LIST_ITEMS_MUTATION } from '../../gql/shoppingLists';
import {
  SHOPPING_LIST_PRIORITY,
  SHOPPING_LIST_PRIORITY_OPTIONS,
} from '../../constants/shoppingListPriorities';

const AddShoppingListItemModal = ({
  isOpen,
  onClose,
  refetch,
  shoppingListId,
}) => {
  const [nameSnapshot, setNameSnapshot] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [priority, setPriority] = useState([
    SHOPPING_LIST_PRIORITY_OPTIONS.find(
      o => o.id === SHOPPING_LIST_PRIORITY.MEDIUM
    ),
  ]);
  const [itemSelection, setItemSelection] = useState([]);

  const { data: itemsData, loading: itemsLoading } = useQuery(GET_ITEMS_QUERY, {
    skip: !isOpen,
    fetchPolicy: 'cache-and-network',
  });

  const itemOptions = useMemo(
    () =>
      (itemsData?.items || []).map(i => ({
        id: i.id,
        label: `${i.name} (${i.category || '—'})`,
      })),
    [itemsData]
  );

  useEffect(() => {
    if (isOpen) {
      setNameSnapshot('');
      setQuantity('1');
      setUnit('pcs');
      setPriority([
        SHOPPING_LIST_PRIORITY_OPTIONS.find(
          o => o.id === SHOPPING_LIST_PRIORITY.MEDIUM
        ),
      ]);
      setItemSelection([]);
    }
  }, [isOpen, shoppingListId]);

  const [addItems, { loading }] = useMutation(ADD_SHOPPING_LIST_ITEMS_MUTATION, {
    onCompleted: () => {
      toaster.positive('Item added', {});
      refetch();
      onClose();
    },
    onError: err => {
      toaster.negative(err.message, {});
    },
  });

  const handleSubmit = () => {
    const selectedId = itemSelection[0]?.id;
    const fromCatalog = selectedId
      ? itemsData?.items?.find(i => i.id === selectedId)
      : null;
    const name = (fromCatalog?.name || nameSnapshot).trim();
    if (!name) {
      toaster.negative('Name is required (pick an item or type a name)', {});
      return;
    }
    const q = Number.parseFloat(quantity);
    if (Number.isNaN(q) || q <= 0) {
      toaster.negative('Quantity must be a positive number', {});
      return;
    }
    if (!unit.trim()) {
      toaster.negative('Unit is required', {});
      return;
    }
    const row = {
      shoppingListId,
      nameSnapshot: name,
      quantity: q,
      unit: unit.trim(),
      priority: priority[0]?.id || SHOPPING_LIST_PRIORITY.MEDIUM,
    };
    if (fromCatalog?.id) {
      row.itemId = fromCatalog.id;
    }
    addItems({ variables: { items: [row] } });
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
      <ModalHeader>Add line</ModalHeader>
      <ModalBody>
        <FormControl
          label="Catalog item (optional)"
          caption="If set, name is taken from the item"
        >
          <Select
            options={itemOptions}
            value={itemSelection}
            onChange={p => {
              const val = p.value || [];
              setItemSelection(val);
              const id = val[0]?.id;
              if (id && itemsData?.items) {
                const full = itemsData.items.find(i => i.id === id);
                if (full) {
                  setNameSnapshot(full.name);
                }
              }
            }}
            placeholder="None — manual name below"
            isLoading={itemsLoading}
            clearable
          />
        </FormControl>
        <FormControl label="Name on list">
          <Input
            value={nameSnapshot}
            onChange={e => setNameSnapshot(e.target.value)}
            placeholder="Product name"
          />
        </FormControl>
        <FormControl label="Quantity">
          <Input
            value={quantity}
            onChange={e => setQuantity(e.target.value)}
            type="number"
          />
        </FormControl>
        <FormControl label="Unit">
          <Input value={unit} onChange={e => setUnit(e.target.value)} />
        </FormControl>
        <FormControl label="Priority">
          <Select
            options={SHOPPING_LIST_PRIORITY_OPTIONS}
            value={priority}
            onChange={p => setPriority(p.value || [])}
            clearable={false}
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
          Add
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default AddShoppingListItemModal;
