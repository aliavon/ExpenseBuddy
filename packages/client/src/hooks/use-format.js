import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { formatDate, formatMoney, formatNumber } from '../utils/format';

// Subscribes to language changes so components re-render with the new separators and date order.
const useFormat = () => {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage || i18n.language;

  return useMemo(
    () => ({
      language,
      formatDate: (value, options) => formatDate(value, options, language),
      formatNumber: (value, options) => formatNumber(value, options, language),
      formatMoney: (amount, currencyCode) => formatMoney(amount, currencyCode, language),
    }),
    [language]
  );
};

export default useFormat;
