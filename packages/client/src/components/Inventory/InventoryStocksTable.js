import React, { useEffect, useMemo, useState } from 'react';
import {
  StatefulDataTable,
  StringColumn,
  NumericalColumn,
} from 'baseui/data-table';
import { useTranslation } from 'react-i18next';
import { Eye, Pencil, Plus } from '../../icons';

const InventoryStocksTable = ({
  data,
  onEdit,
  onAdjust,
  onShowMovements,
}) => {
  const { t } = useTranslation();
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

  return (
    <StatefulDataTable
      columns={columns}
      rows={rows}
      rowActions={rowActions}
    />
  );
};

export default InventoryStocksTable;
