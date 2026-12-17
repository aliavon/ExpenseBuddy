import React from 'react';
import { useQuery } from '@apollo/client';
import { Block } from 'baseui/block';
import { Spinner } from 'baseui/spinner';
import { Notification } from 'baseui/notification';
import { LabelMedium, ParagraphSmall } from 'baseui/typography';
import { Button, SIZE } from 'baseui/button';

import { GET_INVENTORY_MOVEMENTS_QUERY } from '../../gql/inventory';

const InventoryMovementsPanel = ({ itemId, itemLabel, onClear }) => {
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
          Select “Movements” on a row to load history for that item.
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
          Movements —
          {' '}
          {itemLabel || itemId}
        </LabelMedium>
        <Button
          size={SIZE.mini} kind="tertiary"
          onClick={onClear}>
          Clear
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
                {m.reason}
                {m.note ? ` — ${m.note}` : ''}
              </ParagraphSmall>
            </li>
          ))}
          {(!data?.getInventoryMovements?.items ||
            data.getInventoryMovements.items.length === 0) && (
            <ParagraphSmall color="contentSecondary">
              No movements yet.
            </ParagraphSmall>
          )}
        </ul>
      )}
    </Block>
  );
};

export default InventoryMovementsPanel;
