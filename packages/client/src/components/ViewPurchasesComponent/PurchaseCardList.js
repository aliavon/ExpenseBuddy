import React from 'react';
import { Block } from 'baseui/block';
import { Button, SIZE } from 'baseui/button';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { useTranslation } from 'react-i18next';

import useFormat from '../../hooks/use-format';
import { MIN_TOUCH_TARGET } from '../../constants/breakpoints';

const touchButton = { BaseButton: { style: { minHeight: `${MIN_TOUCH_TARGET}px`, minWidth: `${MIN_TOUCH_TARGET}px` } } };

// Compact layout of the purchases table for narrow screens: one card per purchase with the same fields
const PurchaseCardList = ({ data = [], onEditPurchase, onEditCategory }) => {
  const { t } = useTranslation();
  const { formatDate, formatMoney, formatNumber } = useFormat();

  return (
    <Block width="100%" testid="purchase-cards">
      {data.map(purchase => (
        <Block
          key={purchase.id}
          testid="purchase-card"
          padding="scale500"
          marginBottom="scale400"
          backgroundColor="primary50"
          overrides={{ Block: { style: { borderRadius: '8px', boxSizing: 'border-box', overflowWrap: 'anywhere' } } }}
        >
          <LabelMedium>{purchase.item?.name}</LabelMedium>
          <ParagraphSmall color="contentSecondary" margin="0">
            {`${t('purchases.view.columns.category')}: ${purchase.item?.category}`}
          </ParagraphSmall>
          <ParagraphSmall margin="0">
            {`${t('purchases.view.columns.quantity')}: ${formatNumber(purchase.quantity)} ${purchase.unit}`}
          </ParagraphSmall>
          <ParagraphSmall margin="0">
            {`${t('purchases.view.columns.price')}: ${formatMoney(purchase.price)}`}
          </ParagraphSmall>
          <ParagraphSmall margin="0">
            {`${t('purchases.view.columns.discount')}: ${formatNumber(purchase.discount)}%`}
          </ParagraphSmall>
          <ParagraphSmall margin="0">
            {`${t('purchases.view.columns.date')}: ${formatDate(+purchase.date)}`}
          </ParagraphSmall>
          {purchase.note ? (
            <ParagraphSmall margin="0">
              {`${t('purchases.view.columns.note')}: ${purchase.note}`}
            </ParagraphSmall>
          ) : null}
          <Block
            display="flex" gridGap="scale300"
            marginTop="scale300" flexWrap>
            <Button
              size={SIZE.compact}
              overrides={touchButton}
              onClick={() => onEditPurchase(purchase)}
            >
              {t('purchases.view.rowActions.editPurchase')}
            </Button>
            <Button
              size={SIZE.compact}
              kind="secondary"
              overrides={touchButton}
              onClick={() => onEditCategory(purchase.item)}
            >
              {t('purchases.view.rowActions.editCategory')}
            </Button>
          </Block>
        </Block>
      ))}
    </Block>
  );
};

export default PurchaseCardList;
