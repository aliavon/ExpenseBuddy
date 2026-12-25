import React, { useEffect, useMemo, useState } from 'react';
import {
  StatefulDataTable,
  StringColumn,
  NumericalColumn,
} from 'baseui/data-table';
import { Block } from 'baseui/block';
import { useTranslation } from 'react-i18next';
import { Eye, Pencil, Plus } from '../../icons';
import useBreakpoint from '../../hooks/use-breakpoint';
import { BREAKPOINT } from '../../constants/breakpoints';
import InventoryStockCards from './InventoryStockCards';

const InventoryStocksTable = ({
  data,
  onEdit,
  onAdjust,
  onShowMovements,
}) => {
  const { t } = useTranslation();
  const isMobile = useBreakpoint() === BREAKPOINT.MOBILE;
  const [rows, setRows] = useState([]);

  useEffect(() => {
    if (data) {
      setRows(
        data.map(stock => ({
          id: String(stock.id),
          data: stock,
        }))
      );
    }
  }, [data]);

  const columns = useMemo(() => [
    StringColumn({
      title: t('inventory.table.item'),
      mapDataToValue: row => row.item?.name || '—',
    }),
    StringColumn({
      title: t('inventory.table.category'),
      mapDataToValue: row => row.item?.category || '—',
    }),
    NumericalColumn({
      title: t('inventory.table.qty'),
      mapDataToValue: row => row.currentQuantity,
      precision: 3,
    }),
    StringColumn({
      title: t('inventory.table.unit'),
      mapDataToValue: row => row.unit,
    }),
    NumericalColumn({
      title: t('inventory.table.min'),
      mapDataToValue: row => row.minThreshold,
      precision: 3,
    }),
    StringColumn({
      title: t('inventory.table.status'),
      mapDataToValue: row => (row.isLowStock ? t('inventory.table.lowStock') : t('inventory.table.ok')),
    }),
  ], [t]);

  const rowActions = [
    {
      label: t('inventory.table.movements'),
      onClick: ({ row }) => onShowMovements(row.data),
      renderIcon: function MovementsIcon({ size }) {
        return <Eye size={size} />;
      },
    }, {
      label: t('inventory.table.adjust'),
      onClick: ({ row }) => onAdjust(row.data),
      renderIcon: function AdjustIcon({ size }) {
        return <Plus size={size} />;
      },
    }, {
      label: t('inventory.table.edit'),
      onClick: ({ row }) => onEdit(row.data),
      renderIcon: function EditIcon({ size }) {
        return <Pencil size={size} />;
      },
    },
  ];

  if (isMobile) {
    return (
      <InventoryStockCards
        data={data}
        onEdit={onEdit}
        onAdjust={onAdjust}
        onShowMovements={onShowMovements}
      />
    );
  }

  return (
    <Block
      height="100%" testid="inventory-table"
      overrides={{ Block: { style: { overflowX: 'auto', maxWidth: '100%' } } }}>
      <StatefulDataTable
        columns={columns}
        rows={rows}
        rowActions={rowActions}
      />
    </Block>
  );
};

export default InventoryStocksTable;
