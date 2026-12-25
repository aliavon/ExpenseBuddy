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
import { useTranslation } from 'react-i18next';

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
  const { t } = useTranslation();
  const priorityOptions = useMemo(
    () => SHOPPING_LIST_PRIORITY_OPTIONS.map(({ id, labelKey }) => ({ id, label: t(labelKey) })),
    [t]
  );
  const [nameSnapshot, setNameSnapshot] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  // Only the id is kept so the selected label follows the language
  const [priorityId, setPriorityId] = useState(SHOPPING_LIST_PRIORITY.MEDIUM);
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
      setPriorityId(SHOPPING_LIST_PRIORITY.MEDIUM);
      setItemSelection([]);
    }
  }, [isOpen, shoppingListId]);

  const [addItems, { loading }] = useMutation(ADD_SHOPPING_LIST_ITEMS_MUTATION, {
    onCompleted: () => {
      toaster.positive(t('shoppingLists.addLine.added'), {});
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
      toaster.negative(t('shoppingLists.addLine.nameRequired'), {});
      return;
    }
    const q = Number.parseFloat(quantity);
    if (Number.isNaN(q) || q <= 0) {
      toaster.negative(t('shoppingLists.addLine.quantityInvalid'), {});
      return;
    }
    if (!unit.trim()) {
      toaster.negative(t('shoppingLists.addLine.unitRequired'), {});
      return;
    }
    const row = {
      shoppingListId,
      nameSnapshot: name,
      quantity: q,
      unit: unit.trim(),
      priority: priorityId || SHOPPING_LIST_PRIORITY.MEDIUM,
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
      <ModalHeader>{t('shoppingLists.addLine.title')}</ModalHeader>
      <ModalBody>
        <FormControl
          label={t('shoppingLists.addLine.catalogItem')}
          caption={t('shoppingLists.addLine.catalogCaption')}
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
            placeholder={t('shoppingLists.addLine.catalogPlaceholder')}
            isLoading={itemsLoading}
            clearable
          />
        </FormControl>
        <FormControl label={t('shoppingLists.addLine.name')}>
          <Input
            value={nameSnapshot}
            onChange={e => setNameSnapshot(e.target.value)}
            placeholder={t('shoppingLists.addLine.namePlaceholder')}
          />
        </FormControl>
        <FormControl label={t('shoppingLists.addLine.quantity')}>
          <Input
            value={quantity}
            onChange={e => setQuantity(e.target.value)}
            type="number"
          />
        </FormControl>
        <FormControl label={t('shoppingLists.addLine.unit')}>
          <Input value={unit} onChange={e => setUnit(e.target.value)} />
        </FormControl>
        <FormControl label={t('shoppingLists.addLine.priority')}>
          <Select
            options={priorityOptions}
            value={priorityOptions.filter(o => o.id === priorityId)}
            onChange={p => setPriorityId(p.value?.[0]?.id || SHOPPING_LIST_PRIORITY.MEDIUM)}
            clearable={false}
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
          {t('shoppingLists.addLine.submit')}
        </Button>
      </ModalFooter>
    </Modal>
  );
};

export default AddShoppingListItemModal;
