import React from 'react';
import { Block } from 'baseui/block';
import { Card } from 'baseui/card';
import { HeadingSmall, LabelMedium } from 'baseui/typography';
import { Spinner } from 'baseui/spinner';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useQuery } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import { GET_INCOME_BY_TYPE_QUERY } from '../../../gql/income';
import useFormat from '../../../hooks/use-format';

const COLORS = [
  '#0088FE',
  '#00C49F',
  '#FFBB28',
  '#FF8042',
  '#8884D8',
  '#82CA9D',
];

const IncomeByTypeChart = ({ dateFrom, dateTo }) => {
  const { t } = useTranslation();
  const { formatMoney, formatNumber } = useFormat();
  const { data, loading, error } = useQuery(GET_INCOME_BY_TYPE_QUERY, {
    variables: { dateFrom, dateTo },
    skip: !dateFrom || !dateTo,
  });

  if (loading) {
    return (
      <Card>
        <Block
          display="flex" justifyContent="center"
          alignItems="center" minHeight="300px">
          <Spinner />
        </Block>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <LabelMedium color="negative">
          {t('income.charts.loadFailed', { message: error.message })}
        </LabelMedium>
      </Card>
    );
  }

  const chartData = data?.getIncomeByType || [];

  if (chartData.length === 0) {
    return (
      <Card>
        <HeadingSmall marginTop="0" marginBottom="scale300">
          {t('income.charts.byType')}
        </HeadingSmall>
        <LabelMedium color="contentSecondary">{t('income.charts.empty')}</LabelMedium>
      </Card>
    );
  }

  const formattedData = chartData.map(item => ({
    name: item.type.name,
    value: item.amount,
    percentage: item.percentage,
  }));

  const renderCustomLabel = ({ name, percentage }) =>
    `${name} (${formatNumber(percentage, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%)`;

  return (
    <Card>
      <HeadingSmall marginTop="0" marginBottom="scale600">
        {t('income.charts.byType')}
      </HeadingSmall>
      <ResponsiveContainer width="100%" height={300}>
        <PieChart>
          <Pie
            data={formattedData}
            cx="50%"
            cy="50%"
            labelLine={false}
            label={renderCustomLabel}
            outerRadius={80}
            fill="#8884d8"
            dataKey="value"
          >
            {formattedData.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={COLORS[index % COLORS.length]}
              />
            ))}
          </Pie>
          <Tooltip formatter={value => `$${formatMoney(value)}`} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </Card>
  );
};

export default IncomeByTypeChart;

