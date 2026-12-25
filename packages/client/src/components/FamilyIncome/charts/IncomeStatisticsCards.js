import React from 'react';
import { Block } from 'baseui/block';
import { Card } from 'baseui/card';
import { HeadingXLarge, LabelMedium } from 'baseui/typography';
import { Spinner } from 'baseui/spinner';
import { useQuery } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import { GET_INCOME_STATISTICS_QUERY } from '../../../gql/income';
import useFormat from '../../../hooks/use-format';

const StatCard = ({ title, value, loading }) => (
  <Card>
    {loading ? (
      <Block
        display="flex" justifyContent="center"
        alignItems="center" minHeight="100px">
        <Spinner />
      </Block>
    ) : (
      <Block>
        <HeadingXLarge marginTop="0" marginBottom="scale300">
          {value}
        </HeadingXLarge>
        <LabelMedium color="contentSecondary">{title}</LabelMedium>
      </Block>
    )}
  </Card>
);

const IncomeStatisticsCards = ({ dateFrom, dateTo }) => {
  const { t } = useTranslation();
  const { formatMoney } = useFormat();
  const { data, loading, error } = useQuery(GET_INCOME_STATISTICS_QUERY, {
    variables: { dateFrom, dateTo },
    skip: !dateFrom || !dateTo,
  });

  if (error) {
    return (
      <LabelMedium color="negative">
        {t('income.stats.loadFailed', { message: error.message })}
      </LabelMedium>
    );
  }

  const stats = data?.getIncomeStatistics;

  return (
    <Block
      display="grid"
      gridTemplateColumns={[
        '1fr',
        '1fr',
        '1fr 1fr',
        '1fr 1fr 1fr 1fr',
      ]}
      gridGap="scale600"
      marginBottom="scale800"
    >
      <StatCard
        title={t('income.stats.total')}
        value={stats ? `$${formatMoney(stats.totalIncome)}` : '-'}
        loading={loading}
      />
      <StatCard
        title={t('income.stats.average')}
        value={stats ? `$${formatMoney(stats.averageIncome)}` : '-'}
        loading={loading}
      />
      <StatCard
        title={t('income.stats.count')}
        value={stats?.incomeCount || '-'}
        loading={loading}
      />
      <StatCard
        title={t('income.stats.top')}
        value={
          stats?.topContributor
            ? `${stats.topContributor.firstName} ${stats.topContributor.lastName}`
            : t('income.stats.na')
        }
        loading={loading}
      />
    </Block>
  );
};

export default IncomeStatisticsCards;

