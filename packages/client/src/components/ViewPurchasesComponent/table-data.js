import React, { useEffect, useMemo, useState, useRef } from 'react';
import { Block } from 'baseui/block';
import { gql, useMutation } from '@apollo/client';
import {
  StatefulDataTable,
  CategoricalColumn,
  NumericalColumn,
  StringColumn,
  NUMERICAL_FORMATS,
  DatetimeColumn,
} from 'baseui/data-table';
import { toaster } from 'baseui/toast';
import { Button, SIZE } from 'baseui/button';
import { Drawer } from 'baseui/drawer';
import { LabelMedium } from 'baseui/typography';
import { useTranslation } from 'react-i18next';
// import {TableBuilder, TableBuilderColumn} from 'baseui/table-semantic';
// todo: refactor to use TableBuilder

import useFormat from '../../hooks/use-format';
import useBreakpoint from '../../hooks/use-breakpoint';
import { BREAKPOINT } from '../../constants/breakpoints';
import { Pencil, Tag } from '../../icons';
import EditPurchase from './edit-purchase';
import EditItemCategoryModal from './EditItemCategoryModal';
import PurchaseCardList from './PurchaseCardList';

export const buildColumns = t => [
  StringColumn({
    title: t('purchases.view.columns.name'),
    mapDataToValue: data => data.item.name,
  }),
  NumericalColumn({
    title: t('purchases.view.columns.quantity'),
    fillWidth: false,
    precision: 3,
    mapDataToValue: data => data.quantity,
  }),
  StringColumn({
    title: t('purchases.view.columns.unit'),
    fillWidth: false,
    mapDataToValue: data => data.unit,
  }),
  NumericalColumn({
    title: t('purchases.view.columns.price'),
    precision: 3,
    fillWidth: false,
    mapDataToValue: data => data.price,
  }),
  CategoricalColumn({
    title: t('purchases.view.columns.category'),
    fillWidth: false,
    mapDataToValue: data => data.item.category,
  }),
  NumericalColumn({
    title: t('purchases.view.columns.discount'),
    fillWidth: false,
    format: NUMERICAL_FORMATS.PERCENTAGE,
    precision: 0,
    mapDataToValue: data => data.discount,
  }),
  DatetimeColumn({
    title: t('purchases.view.columns.date'),
    fillWidth: false,
    mapDataToValue: data => +data.date,
    formatString: t('purchases.view.dateFormat'),
    filterable: false,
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
  const { formatMoney } = useFormat();
  const breakpoint = useBreakpoint();
  const isMobile = breakpoint === BREAKPOINT.MOBILE;
  const columns = useMemo(() => buildColumns(t), [t]);
  const ref = useRef();
  const [sum, setSum] = useState(0);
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

  useEffect(() => {
    if (isMobile) {
      return undefined;
    }
    const calculateSum = () => {
      const rows = ref.current?.getRows ? ref.current.getRows() : [];
      const total = rows.reduce((acc, row) => acc + (row.data.price || 0), 0);
      setSum(total);
    };

    const intervalId = setInterval(calculateSum, 1000);

    return () => clearInterval(intervalId);
  }, [isMobile]);

  const mobileSum = useMemo(() => (data || []).reduce((acc, r) => acc + (r.price || 0), 0), [data]);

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
          <LabelMedium>
            {t('purchases.view.sum')}
            {` ${formatMoney(sum)} ${t('common.currencySymbol')}`}
          </LabelMedium>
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
