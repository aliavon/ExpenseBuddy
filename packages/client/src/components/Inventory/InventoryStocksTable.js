import React, { useEffect, useState } from 'react';
import {
  StatefulDataTable,
  StringColumn,
  NumericalColumn,
} from 'baseui/data-table';
import { Eye, Pencil, Plus } from '../../icons';

const InventoryStocksTable = ({
  data,
  onEdit,
  onAdjust,
  onShowMovements,
}) => {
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

  const columns = [
    StringColumn({
      title: 'Item',
      mapDataToValue: row => row.item?.name || '—',
    }),
    StringColumn({
      title: 'Category',
      mapDataToValue: row => row.item?.category || '—',
    }),
    NumericalColumn({
      title: 'Qty',
      mapDataToValue: row => row.currentQuantity,
      precision: 3,
    }),
    StringColumn({
      title: 'Unit',
      mapDataToValue: row => row.unit,
    }),
    NumericalColumn({
      title: 'Min',
      mapDataToValue: row => row.minThreshold,
      precision: 3,
    }),
    StringColumn({
      title: 'Status',
      mapDataToValue: row => (row.isLowStock ? 'Low stock' : 'OK'),
    }),
  ];

  const rowActions = [
    {
      label: 'Movements',
      onClick: ({ row }) => onShowMovements(row.data),
      renderIcon: function MovementsIcon({ size }) {
        return <Eye size={size} />;
      },
    }, {
      label: 'Adjust qty',
      onClick: ({ row }) => onAdjust(row.data),
      renderIcon: function AdjustIcon({ size }) {
        return <Plus size={size} />;
      },
    }, {
      label: 'Edit line',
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
