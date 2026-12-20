import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import {
  LANGUAGE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
} from '../i18n/languages';

const useLanguage = () => {
  const { i18n } = useTranslation();

  const setLanguage = useCallback(
    code => {
      if (!isSupportedLanguage(code)) {
        return;
      }

      i18n.changeLanguage(code);
      document.documentElement.lang = code;
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
      } catch (e) {
        // the choice still applies for this session when storage is blocked
      }
    },
    [i18n]
  );

  return {
    language: i18n.resolvedLanguage || i18n.language,
    setLanguage,
    supportedLanguages: SUPPORTED_LANGUAGES,
  };
};

export default useLanguage;
