export const SUPPORTED_LANGUAGES = ['en', 'pl'];
export const DEFAULT_LANGUAGE = 'en';
export const LANGUAGE_STORAGE_KEY = 'language';

export const isSupportedLanguage = code => SUPPORTED_LANGUAGES.includes(code);
