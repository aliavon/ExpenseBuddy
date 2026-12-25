import React, { useEffect, useMemo, useState } from 'react';
import { Block } from 'baseui/block';
import { Button, SIZE } from 'baseui/button';
import {
  StatefulDataTable,
  StringColumn,
  CategoricalColumn,
} from 'baseui/data-table';
import { useTranslation } from 'react-i18next';
import useFormat from '../../hooks/use-format';
import { Pencil, Trash } from '../../icons';
import FormattedNumberColumn from '../data-table/formatted-number-column';

const FamilyIncomeTable = ({ data, onEdit, onDelete }) => {
  const { t } = useTranslation();
  const { formatMoney, formatDate } = useFormat();
  const [rows, setRows] = useState([]);

  useEffect(() => {
    if (data) {
      setRows(
        data.map(record => ({
          id: String(record.id),
          data: record,
        }))
      );
    }
  }, [data]);

  const columns = useMemo(() => [
    FormattedNumberColumn({
      title: t('income.table.date'),
      align: 'left',
      formatValue: value => formatDate(value),
      mapDataToValue: data => {
        // Handle both ISO string and timestamp
        const dateValue = data.date;
        // If it's an ISO string, convert to timestamp
        if (typeof dateValue === 'string' && dateValue.includes('-')) {
          return new Date(dateValue).getTime();
        }
        // If it's a timestamp string, convert to number
        return +dateValue;
      },
    }),
    FormattedNumberColumn({
      title: t('income.table.amount'),
      mapDataToValue: data => data.amount,
      formatValue: value => formatMoney(value),
    }),
    StringColumn({
      title: t('income.table.currency'),
      mapDataToValue: data => data.currency?.code || '-',
    }),
    CategoricalColumn({
      title: t('income.table.type'),
      mapDataToValue: data => data.type?.name || '-',
    }),
    StringColumn({
      title: t('income.table.contributor'),
      mapDataToValue: data => data.contributor?.fullName || '-',
    }),
    CategoricalColumn({
      title: t('income.table.periodicity'),
      mapDataToValue: data => t(`income.periodicity.${data.periodicity}`, { defaultValue: data.periodicity }),
    }),
    StringColumn({
      title: t('income.table.note'),
      mapDataToValue: data => data.note || '-',
    }),
  ], [t, formatMoney, formatDate]);

  const rowActions = [
    {
      label: t('income.table.edit'),
      onClick: ({ row }) => onEdit(row.data),
      renderIcon: function RenderEditIcon({ size }) {
        return <Pencil size={size} />;
      },
    }, {
      label: t('income.table.delete'),
      onClick: ({ row }) => onDelete(row.data),
      renderIcon: function RenderDeleteIcon({ size }) {
        return <Trash size={size} />;
      },
    },
  ];

  return (
    <Block height="100%" overrides={{ Block: { style: { overflowX: 'auto', maxWidth: '100%' } } }}>
      <StatefulDataTable
        columns={columns} rows={rows}
        rowActions={rowActions} />
    </Block>
  );
};

export default FamilyIncomeTable;
