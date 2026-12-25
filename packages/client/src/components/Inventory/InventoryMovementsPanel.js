import React from 'react';
import { useQuery } from '@apollo/client';
import { Block } from 'baseui/block';
import { Spinner } from 'baseui/spinner';
import { Notification } from 'baseui/notification';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { Button, SIZE } from 'baseui/button';
import { useTranslation } from 'react-i18next';

import { GET_INVENTORY_MOVEMENTS_QUERY } from '../../gql/inventory';
import { getInventoryReasonLabelKey } from '../../constants/inventoryReasons';

const InventoryMovementsPanel = ({ itemId, itemLabel, onClear }) => {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(GET_INVENTORY_MOVEMENTS_QUERY, {
    skip: !itemId,
    variables: {
      filters: itemId ? { itemId } : {},
      pagination: { page: 1, limit: 50 },
      sort: { sortBy: 'createdAt', sortOrder: 'desc' },
    },
    fetchPolicy: 'cache-and-network',
  });

  if (!itemId) {
    return (
      <Block
        padding="scale600"
        backgroundColor="backgroundSecondary"
        borderRadius="scale200"
        testid="inventory-movements-empty"
      >
        <ParagraphSmall color="contentSecondary">
          {t('inventory.movements.empty')}
        </ParagraphSmall>
      </Block>
    );
  }

  return (
    <Block
      padding="scale600"
      backgroundColor="backgroundSecondary"
      borderRadius="scale200"
      testid="inventory-movements-panel"
    >
      <Block
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        marginBottom="scale400"
      >
        <LabelMedium>
          {t('inventory.movements.title', { item: itemLabel || itemId })}
        </LabelMedium>
        <Button
          size={SIZE.mini} kind="tertiary"
          onClick={onClear}>
          {t('inventory.movements.clear')}
        </Button>
      </Block>

      {loading && (
        <Block
          display="flex" justifyContent="center"
          padding="scale800">
          <Spinner />
        </Block>
      )}

      {error && (
        <Notification kind="negative">
          {error.message}
        </Notification>
      )}

      {!loading && !error && (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {(data?.getInventoryMovements?.items || []).map(m => (
            <li key={m.id} style={{ padding: '8px 0', borderBottom: '1px solid #e2e2e2' }}>
              <ParagraphSmall>
                <strong>
                  {m.createdAt}
                </strong>
                {' · '}
                Δ
                {m.delta}
                {' → '}
                {m.resultingQuantity != null ? m.resultingQuantity : '—'}
                {' · '}
                {t(getInventoryReasonLabelKey(m.reason), { defaultValue: m.reason })}
                {m.note ? ` — ${m.note}` : ''}
              </ParagraphSmall>
            </li>
          ))}
          {(!data?.getInventoryMovements?.items ||
            data.getInventoryMovements.items.length === 0) && (
            <ParagraphSmall color="contentSecondary">
              {t('inventory.movements.none')}
            </ParagraphSmall>
          )}
        </ul>
      )}
    </Block>
  );
};

export default InventoryMovementsPanel;
