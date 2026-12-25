import React from 'react';
import { Block } from 'baseui/block';
import { Button, SIZE } from 'baseui/button';
import { Tag, KIND } from 'baseui/tag';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { useTranslation } from 'react-i18next';

import useFormat from '../../hooks/use-format';

// Compact layout of the inventory table for narrow screens: one card per stock line with the same fields
const InventoryStockCards = ({ data = [], onEdit, onAdjust, onShowMovements }) => {
  const { t } = useTranslation();
  const { formatNumber } = useFormat();

  return (
    <Block width="100%" testid="inventory-cards">
      {data.map(stock => (
        <Block
          key={stock.id}
          testid="inventory-card"
          padding="scale500"
          marginBottom="scale400"
          backgroundColor="primary50"
          overrides={{ Block: { style: { borderRadius: '8px', boxSizing: 'border-box', overflowWrap: 'anywhere' } } }}
        >
          <Block
            display="flex" justifyContent="space-between"
            alignItems="flex-start" gridGap="scale300">
            <LabelMedium>{stock.item?.name || '—'}</LabelMedium>
            <Tag closeable={false} kind={stock.isLowStock ? KIND.warning : KIND.positive}>
              {stock.isLowStock ? t('inventory.table.lowStock') : t('inventory.table.ok')}
            </Tag>
          </Block>
          <ParagraphSmall color="contentSecondary" margin="0">
            {`${t('inventory.table.category')}: ${stock.item?.category || '—'}`}
          </ParagraphSmall>
          <ParagraphSmall margin="0">
            {`${t('inventory.table.qty')}: ${formatNumber(stock.currentQuantity)} ${stock.unit}`}
          </ParagraphSmall>
          <ParagraphSmall margin="0">
            {`${t('inventory.table.min')}: ${formatNumber(stock.minThreshold)}`}
          </ParagraphSmall>
          <Block
            display="flex" gridGap="scale300"
            marginTop="scale300" flexWrap>
            <Button
              size={SIZE.compact} kind="secondary"
              onClick={() => onShowMovements(stock)}>
              {t('inventory.table.movements')}
            </Button>
            <Button size={SIZE.compact} onClick={() => onAdjust(stock)}>
              {t('inventory.table.adjust')}
            </Button>
            <Button
              size={SIZE.compact} kind="secondary"
              onClick={() => onEdit(stock)}>
              {t('inventory.table.edit')}
            </Button>
          </Block>
        </Block>
      ))}
    </Block>
  );
};

export default InventoryStockCards;
