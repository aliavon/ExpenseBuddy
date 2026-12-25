import React, { useEffect, useMemo, useState, useRef } from 'react';
import { Block } from 'baseui/block';
import { gql, useMutation } from '@apollo/client';
import {
  StatefulDataTable,
  CategoricalColumn,
  StringColumn,
} from 'baseui/data-table';
import { toaster } from 'baseui/toast';
import { Button, SIZE } from 'baseui/button';
import { Drawer } from 'baseui/drawer';
import { useTranslation } from 'react-i18next';
// import {TableBuilder, TableBuilderColumn} from 'baseui/table-semantic';
// todo: refactor to use TableBuilder

import useFormat from '../../hooks/use-format';
import useBreakpoint from '../../hooks/use-breakpoint';
import FormattedNumberColumn from '../data-table/formatted-number-column';
import { BREAKPOINT } from '../../constants/breakpoints';
import { Pencil, Tag } from '../../icons';
import EditPurchase from './edit-purchase';
import EditItemCategoryModal from './EditItemCategoryModal';
import PurchaseCardList from './PurchaseCardList';

const defaultFormatters = {
  formatMoney: value => Number(value).toFixed(2),
  formatNumber: value => String(value),
  formatDate: value => new Date(value).toLocaleDateString(),
};

export const buildColumns = (t, formatters = defaultFormatters) => [
  StringColumn({
    title: t('purchases.view.columns.name'),
    mapDataToValue: data => data.item.name,
  }),
  FormattedNumberColumn({
    title: t('purchases.view.columns.quantity'),
    formatValue: value => formatters.formatNumber(value, { maximumFractionDigits: 3 }),
    mapDataToValue: data => data.quantity,
  }),
  StringColumn({
    title: t('purchases.view.columns.unit'),
    fillWidth: false,
    mapDataToValue: data => data.unit,
  }),
  FormattedNumberColumn({
    title: t('purchases.view.columns.price'),
    formatValue: value => formatters.formatMoney(value),
    mapDataToValue: data => data.price,
  }),
  CategoricalColumn({
    title: t('purchases.view.columns.category'),
    fillWidth: false,
    mapDataToValue: data => data.item.category,
  }),
  FormattedNumberColumn({
    title: t('purchases.view.columns.discount'),
    formatValue: value => `${formatters.formatNumber(value, { maximumFractionDigits: 0 })}%`,
    mapDataToValue: data => data.discount,
  }),
  FormattedNumberColumn({
    title: t('purchases.view.columns.date'),
    align: 'left',
    formatValue: value => formatters.formatDate(value),
    mapDataToValue: data => +data.date,
  }),
  StringColumn({
    title: t('purchases.view.columns.note'),
    mapDataToValue: data => data.note,
  }),
];

const handleInitialData = data => data.map(r => ({
  id: String(r.id),
  data: r,
}));

const DELETE_PURCHASES = gql`
  mutation DeletePurchases($ids: [ID!]!) {
    deletePurchases(ids: $ids)
  }
`;

export default function Table({ data }) {
  const { t } = useTranslation();
  const formatters = useFormat();
  const breakpoint = useBreakpoint();
  const isMobile = breakpoint === BREAKPOINT.MOBILE;
  const columns = useMemo(() => buildColumns(t, formatters), [t, formatters]);
  const ref = useRef();
  const [editRow, setEditRow] = useState(null);
  const [editItems, setEditItems] = useState(null);
  const [rows, setRows] = useState([]);
  const [deletePurchases] = useMutation(DELETE_PURCHASES, {
    refetchQueries: ['GetPurchasesByDate'],
    awaitRefetchQueries: true,
  });

  useEffect(() => {
    data && setRows(handleInitialData(data));
  }, [data]);

  const batchActions = [
    {
      label: t('purchases.view.batch.deleteSelected'),
      onClick: async ({ clearSelection, selection }) => {
        const ids = selection.map(s => s.id);
        const toasterKey = toaster.warning(
          <Block>
            <Block>
              {t('purchases.view.batch.confirmDelete', { total: ids.length })}
            </Block>
            <Button
              onClick={() => {
                deletePurchases({
                  variables: { ids },
                  onCompleted: () => {
                    toaster.clear(toasterKey);
                    clearSelection();
                    toaster.positive(t('purchases.view.batch.deleted'), { autoHideDuration: 3000 });
                  },
                });
              }}
              size={SIZE.mini}
            >
              {t('purchases.view.batch.okay')}
            </Button>
          </Block>, {
            closeable: true,
            autoHideDuration: 20000,
          });
      },
    }, {
      label: t('purchases.view.batch.editCategory'),
      onClick: async ({ selection }) => {
        setEditItems(selection.map(i => i.data.item));
      },
    },
  ];

  const rowActions = [
    {
      label: t('purchases.view.rowActions.editPurchase'),
      onClick: ({ row: { data: { __typename, ...data } } }) => setEditRow(data),
      renderIcon: props => (
        <Pencil
          title={t('purchases.view.rowActions.editPurchase')}
          {...props}
        />
      ),
    }, {
      label: t('purchases.view.rowActions.editCategory'),
      onClick: ({ row: { data } }) => setEditItems([data.item]),
      renderIcon: props => (
        <Tag
          title={t('purchases.view.rowActions.editCategory')}
          {...props}
        />
      ),
    },
  ];

  return (
    <>
      <Drawer
        isOpen={Boolean(editRow)}
        autoFocus
        onClose={() => setEditRow(null)}
      >
        {Boolean(editRow) && (
          <EditPurchase
            initialData={editRow}
            onClose={() => setEditRow(null)}
          />
        )}
      </Drawer>

      {editItems && (
        <EditItemCategoryModal
          isOpen={Boolean(editItems)}
          clearSelection={() => ref.current?.clearSelection()}
          onClose={() => setEditItems(null)}
          items={editItems}
        />
      )}

      {isMobile ? (
        <Block width="100%">
          <PurchaseCardList
            data={data || []}
            onEditPurchase={({ __typename, ...purchase }) => setEditRow(purchase)}
            onEditCategory={item => setEditItems([item])}
          />
        </Block>
      ) : (
        <Block
          height="100%"
          width="100%"
          display="flex"
          alignItems="center"
          gridColumnGap="20px"
          flexWrap
          testid="purchases-table"
          overrides={{ Block: { style: { overflowX: 'auto', maxWidth: '100%' } } }}
        >
          <StatefulDataTable
            onSelectionChange={() => {}}
            initialSortDirection="DESC"
            initialSortIndex={6} // Date index
            controlRef={ref}
            batchActions={batchActions}
            rowActions={rowActions}
            columns={columns}
            rows={rows}
          />
        </Block>
      )}
    </>
  );
}
