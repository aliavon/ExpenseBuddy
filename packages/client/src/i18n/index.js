import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import pl from './locales/pl.json';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
} from './languages';

const readStoredLanguage = () => {
  try {
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch (e) {
    // localStorage throws when storage is blocked by the browser
    return null;
  }
};

// Saved choice first, then the browser language ("pl-PL" matches "pl"), then English.
export const detectLanguage = () => {
  const stored = readStoredLanguage();
  if (isSupportedLanguage(stored)) {
    return stored;
  }

  const browserLanguages =
    typeof navigator === 'undefined' ? [] : navigator.languages || [navigator.language];
  const match = browserLanguages
    .filter(Boolean)
    .map(code => code.toLowerCase().split('-')[0])
    .find(isSupportedLanguage);

  return match || DEFAULT_LANGUAGE;
};

const initialLanguage = detectLanguage();

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, pl: { translation: pl } },
  lng: initialLanguage,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: SUPPORTED_LANGUAGES,
  interpolation: { escapeValue: false },
  initAsync: false,
  react: { useSuspense: false },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLanguage;
}

export default i18n;
