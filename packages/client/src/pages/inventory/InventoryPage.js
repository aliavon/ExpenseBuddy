import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { Block } from 'baseui/block';
import { Button, SIZE, SHAPE } from 'baseui/button';
import { Checkbox } from 'baseui/checkbox';
import { Spinner } from 'baseui/spinner';
import { Notification } from 'baseui/notification';
import { LabelLarge, ParagraphSmall } from 'baseui/typography';
import { Tag, KIND } from 'baseui/tag';
import { useTranslation } from 'react-i18next';

import { Plus } from '../../icons';
import {
  InventoryStocksTable,
  UpsertInventoryModal,
  AdjustQuantityModal,
  InventoryMovementsPanel,
} from '../../components/Inventory';
import { GET_INVENTORY_STOCKS_QUERY } from '../../gql/inventory';

const PAGE_SIZE = 25;

const InventoryPage = () => {
  const { t } = useTranslation();
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [movementsItemId, setMovementsItemId] = useState(null);
  const [movementsItemLabel, setMovementsItemLabel] = useState('');
  const [upsertOpen, setUpsertOpen] = useState(false);
  const [upsertInitial, setUpsertInitial] = useState(null);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustStock, setAdjustStock] = useState(null);

  const variables = {
    filters: lowStockOnly ? { lowStockOnly: true } : {},
    pagination: { page, limit: PAGE_SIZE },
    sort: { sortBy: 'updatedAt', sortOrder: 'desc' },
  };

  const { data, loading, error, refetch } = useQuery(GET_INVENTORY_STOCKS_QUERY, {
    variables,
    fetchPolicy: 'cache-and-network',
  });

  const items = data?.getInventoryStocks?.items || [];
  const pagination = data?.getInventoryStocks?.pagination;
  const totalPages = pagination?.totalPages || 1;

  const openAdd = () => {
    setUpsertInitial(null);
    setUpsertOpen(true);
  };

  const openEdit = stock => {
    setUpsertInitial(stock);
    setUpsertOpen(true);
  };

  const openAdjust = stock => {
    setAdjustStock(stock);
    setAdjustOpen(true);
  };

  const showMovements = stock => {
    setMovementsItemId(stock.item.id);
    setMovementsItemLabel(stock.item.name);
  };

  if (loading && !data) {
    return (
      <Block
        display="flex"
        justifyContent="center"
        alignItems="center"
        minHeight="400px"
        testid="inventory-loading"
      >
        <Spinner />
      </Block>
    );
  }

  if (error) {
    return (
      <Block margin="scale800" testid="inventory-error">
        <Notification
          kind="negative"
          overrides={{ Body: { style: { width: '100%' } } }}
        >
          {t('inventory.page.loadFailed', { message: error.message })}
        </Notification>
      </Block>
    );
  }

  return (
    <Block
      display="flex"
      flexDirection="column"
      margin="scale800" minWidth="0"
      overrides={{ Block: { style: { flex: 1, maxWidth: '100%' } } }}
      testid="inventory-page">
      <Block
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        flexWrap
        marginBottom="scale600"
      >
        <LabelLarge>{t('inventory.title')}</LabelLarge>
        <Button
          size={SIZE.compact}
          shape={SHAPE.pill}
          onClick={openAdd}
          startEnhancer={() => <Plus size={18} />}
        >
          {t('inventory.page.addLine')}
        </Button>
      </Block>

      <ParagraphSmall marginBottom="scale500" color="contentSecondary">
        {t('inventory.page.intro')}
      </ParagraphSmall>

      <Block
        display="flex"
        alignItems="center"
        gridGap="scale400"
        marginBottom="scale500"
        flexWrap
      >
        <Checkbox
          checked={lowStockOnly}
          onChange={e => {
            setLowStockOnly(e.target.checked);
            setPage(1);
          }}
        >
          {t('inventory.page.lowStockOnly')}
        </Checkbox>
        {lowStockOnly && (
          <Tag closeable={false} kind={KIND.warning}>
            {t('inventory.page.lowStockFilterOn')}
          </Tag>
        )}
      </Block>

      <Block marginBottom="scale600" height="100%">
        <InventoryStocksTable
          data={items}
          onEdit={openEdit}
          onAdjust={openAdjust}
          onShowMovements={showMovements}
        />
      </Block>

      <Block
        display="flex"
        alignItems="center"
        gridGap="scale300"
        marginBottom="scale800"
        flexWrap
      >
        <Button
          size={SIZE.compact}
          kind="tertiary"
          disabled={page <= 1}
          onClick={() => setPage(p => Math.max(1, p - 1))}
        >
          {t('inventory.page.previous')}
        </Button>
        <ParagraphSmall>
          {t('inventory.page.pageOf', { page, total: totalPages || 1 })}
        </ParagraphSmall>
        <Button
          size={SIZE.compact}
          kind="tertiary"
          disabled={page >= totalPages}
          onClick={() => setPage(p => p + 1)}
        >
          {t('inventory.page.next')}
        </Button>
      </Block>

      <InventoryMovementsPanel
        itemId={movementsItemId}
        itemLabel={movementsItemLabel}
        onClear={() => {
          setMovementsItemId(null);
          setMovementsItemLabel('');
        }}
      />

      <UpsertInventoryModal
        isOpen={upsertOpen}
        onClose={() => setUpsertOpen(false)}
        refetch={refetch}
        initialStock={upsertInitial}
      />
      <AdjustQuantityModal
        isOpen={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        refetch={refetch}
        stock={adjustStock}
      />
    </Block>
  );
};

export default InventoryPage;
