import React, { useState } from 'react';
import { Input } from 'baseui/input';
import { Button } from 'baseui/button';
import { Textarea } from 'baseui/textarea';
import { DatePicker } from 'baseui/datepicker';
import { useMutation } from '@apollo/client';
import { LabelLarge } from 'baseui/typography';
import { Block } from 'baseui/block';
import { toaster } from 'baseui/toast';
import { useTranslation } from 'react-i18next';

import { UPDATE_PURCHASE_DATA } from '../../gql';
import useDatePickerFormat from '../../hooks/use-date-picker-format';

const EditPurchase = ({ initialData, onClose }) => {
  const { t } = useTranslation();
  const datePickerFormat = useDatePickerFormat();
  const [formData, setFormData] = useState(initialData);
  const [updatePurchase, { loading }] = useMutation(UPDATE_PURCHASE_DATA, {
    onCompleted: () => {
      toaster.positive(t('purchases.view.editPurchase.updated'));
      onClose?.();
    },
    onError: error => {
      toaster.negative(error.message);
    },
  });

  const handleChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSave = async () => {
    // eslint-disable-next-line no-unused-vars
    const { item, ...form } = formData;
    await updatePurchase({
      variables: {
        purchase: {
          id: formData.id,
          ...form,
        },
      },
    });

  };

  return (
    <Block
      display="flex"
      flexDirection="column"
      gridRowGap="14px"
    >
      <LabelLarge paddingBottom="10px">{t('purchases.view.editPurchase.title')}</LabelLarge>
      <LabelLarge paddingBottom="10px">{formData.item.name}</LabelLarge>

      {/* Quantity */}
      <Input
        value={formData.quantity}
        type="number"
        onChange={e => handleChange('quantity', parseInt(e.target.value, 10))}
        placeholder={t('purchases.view.editPurchase.quantity')}
      />

      {/* Unit */}
      <Input
        value={formData.unit}
        onChange={e => handleChange('unit', e.target.value)}
        placeholder={t('purchases.view.editPurchase.unit')}
      />

      {/* Price */}
      <Input
        value={formData.price}
        type="number"
        onChange={e => handleChange('price', parseFloat(e.target.value))}
        placeholder={t('purchases.view.editPurchase.price')}
      />

      {/* Category */}
      <Input
        value={formData.item.category}
        placeholder={t('purchases.view.editPurchase.category')}
        disabled
      />

      {/* Discount */}
      <Input
        value={formData.discount}
        type="number"
        onChange={e => handleChange('discount', parseFloat(e.target.value))}
        placeholder={t('purchases.view.editPurchase.discount')}
      />

      {/* Date */}
      <DatePicker
        {...datePickerFormat}
        value={new Date(parseInt(formData.date, 10))}
        onChange={({ date }) => handleChange('date', date.getTime().toString())}
      />

      {/* Note */}
      <Textarea
        value={formData.note}
        onChange={e => handleChange('note', e.target.value)}
        placeholder={t('purchases.view.editPurchase.note')}
      />

      <Block
        display="flex"
        gridColumnGap="10px"
        marginTop="20px"
      >
        <Button
          onClick={handleSave}
          loading={loading}
          disabled={loading}
        >
          {t('purchases.view.editPurchase.save')}
        </Button>
        <Button
          onClick={onClose}
          kind='secondary'
        >
          {t('purchases.view.editPurchase.cancel')}
        </Button>
      </Block>
    </Block>
  );
};

export default EditPurchase;
