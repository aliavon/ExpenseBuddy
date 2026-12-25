import React, { useState } from 'react';
import { Block } from 'baseui/block';
import { FormControl } from 'baseui/form-control';
import { Datepicker } from 'baseui/datepicker';
import { Button } from 'baseui/button';
import { useTranslation } from 'react-i18next';

import useBreakpoint from '../../hooks/use-breakpoint';
import useDatePickerFormat from '../../hooks/use-date-picker-format';
import { BREAKPOINT, MIN_TOUCH_TARGET } from '../../constants/breakpoints';

const FamilyIncomeFilters = ({ initialFilters, onFilterChange }) => {
  const { t } = useTranslation();
  const isMobile = useBreakpoint() === BREAKPOINT.MOBILE;
  const datePickerFormat = useDatePickerFormat({ range: true });
  // Initialize from parent's filters
  const [dateRange, setDateRange] = useState(() => {
    if (initialFilters?.dateFrom && initialFilters?.dateTo) {
      return [new Date(initialFilters.dateFrom), new Date(initialFilters.dateTo)];
    }
    // Fallback (should not happen if parent provides defaults)
    const startDate = new Date();
    startDate.setDate(1);
    startDate.setMonth(0);
    startDate.setHours(0, 0, 0, 0);
    return [startDate, new Date()];
  });

  const handleApply = () => {
    onFilterChange({
      dateFrom: dateRange[0]?.toISOString() || null,
      dateTo: dateRange[1]?.toISOString() || null,
    });
  };

  return (
    <Block
      width="100%"
      display="flex"
      flexDirection={isMobile ? 'column' : 'row'}
      alignItems={isMobile ? 'stretch' : 'flex-end'}
      gridGap="scale600"
    >
      <Block width="100%">
        <FormControl label={t('income.filters.dateRange')}>
          <Datepicker
            {...datePickerFormat}
            value={dateRange}
            onChange={({ date }) => setDateRange(date)}
            range
            placeholder={t('income.filters.placeholder')}
          />
        </FormControl>
      </Block>

      <Button
        onClick={handleApply}
        overrides={{ BaseButton: { style: { minHeight: `${MIN_TOUCH_TARGET}px` } } }}
      >
        {t('income.filters.apply')}
      </Button>
    </Block>
  );
};

export default FamilyIncomeFilters;
