import React, { useState, useMemo } from 'react';
import { gql, useQuery, NetworkStatus } from '@apollo/client';
import { FormControl } from 'baseui/form-control';
import { DatePicker } from 'baseui/datepicker';
import { Block } from 'baseui/block';
import { LabelMedium, LabelLarge } from 'baseui/typography';
import { useTranslation } from 'react-i18next';

import useFormat from '../../hooks/use-format';
import useDatePickerFormat from '../../hooks/use-date-picker-format';

import Table from './table-data';

// The server sends dates as epoch milliseconds in a string, which `new Date(string)` rejects
const getDate = (formatDate, value) => formatDate(value) || formatDate(+value);

const GET_PURCHASES_BY_DATE = gql`
  query GetPurchasesByDate($startDate: String!, $endDate: String!) {
    purchasesByDate: getPurchases(from: $startDate, to: $endDate) {
      id
      quantity
      unit
      price
      discount
      date
      note
      item {
        id
        name
        category
      }
    }
  }
`;

const ViewPurchasesComponent = () => {
  const { t } = useTranslation();
  const { formatDate, formatMoney } = useFormat();
  const datePickerFormat = useDatePickerFormat({ range: true });
  const [dateRange, setDateRange] = useState(() => {
    let date = new Date();
    date.setDate(1);
    date.setMonth(0);
    date.setHours(0, 0, 0, 0);
    return [date, new Date()];
  });

  const { data, loading, networkStatus } = useQuery(GET_PURCHASES_BY_DATE, {
    variables: {
      startDate: dateRange[0]?.toISOString() || new Date().toISOString(),
      endDate: dateRange[1]?.toISOString() || new Date().toISOString(),
    },
    notifyOnNetworkStatusChange: true,
    skip: !dateRange[0] || !dateRange[1],
  });

  const totalSpending = useMemo(() => data?.purchasesByDate?.reduce((sum, purchase) => sum + purchase.price, 0) || 0, [data]);

  const lastTransactionDate = useMemo(() => [...(data?.purchasesByDate || [])].sort((a, b) => b.date - a.date)[0]?.date, [data]);

  if (loading && networkStatus === NetworkStatus.loading) {
    return t('common.loading');
  }

  return (
    <Block
      width="100%"
      display="flex"
      flexDirection="column"
      alignItems="flex-start"
      overrides={{ Block: { style: { minWidth: 0, maxWidth: '100%' } } }}
    >
      <LabelLarge>{t('purchases.view.title')}</LabelLarge>
      <FormControl label={t('purchases.view.dateRange')}>
        <DatePicker
          {...datePickerFormat}
          value={dateRange}
          onChange={({ date }) => setDateRange(Array.isArray(date) ? date : [date])}
          range
        />
      </FormControl>
      <Block
        display="flex"
        gridColumnGap="20px"
        flexWrap
      >
        <LabelMedium>
          {t('purchases.view.sum')}
          {` ${formatMoney(totalSpending)} ${t('common.currencySymbol')}`}
        </LabelMedium>
        {lastTransactionDate && (
          <LabelMedium color="accent600">
            {t('purchases.view.last')}
            {getDate(formatDate, lastTransactionDate)}
          </LabelMedium>
        ) || null}
      </Block>
      <Table data={data?.purchasesByDate} />
    </Block>
  );
};

export default ViewPurchasesComponent;
