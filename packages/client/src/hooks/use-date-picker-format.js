import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

// baseui date pickers show yyyy/MM/dd unless told otherwise; a range input joins two masks with an en dash
const useDatePickerFormat = ({ range = false } = {}) => {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage || i18n.language;

  return useMemo(() => {
    const mask = t('common.dateMask');
    return {
      formatString: t('common.dateFormat'),
      mask: range ? `${mask} – ${mask}` : mask,
    };
  }, [t, language, range]);
};

export default useDatePickerFormat;
