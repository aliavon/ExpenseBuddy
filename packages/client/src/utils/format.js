import i18n from '../i18n';
import { DEFAULT_LANGUAGE } from '../i18n/languages';

const INTL_LOCALES = { en: 'en-US', pl: 'pl-PL' };

export const getLocale = (language = i18n.resolvedLanguage || i18n.language) =>
  INTL_LOCALES[language] || INTL_LOCALES[DEFAULT_LANGUAGE];

const isBlank = value => value === null || value === undefined || value === '';

const toNumber = value => {
  if (isBlank(value) || typeof value === 'boolean') {
    return null;
  }

  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : null;
};

const toDate = value => {
  if (isBlank(value) || typeof value === 'boolean') {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// Bad input and bad currency codes yield '' so a broken value never crashes a render.
export const formatNumber = (value, options = {}, language) => {
  const number = toNumber(value);
  if (number === null) {
    return '';
  }

  try {
    return new Intl.NumberFormat(getLocale(language), options).format(number);
  } catch (e) {
    return '';
  }
};

export const formatMoney = (amount, currencyCode, language) => {
  if (!currencyCode) {
    return formatNumber(amount, { minimumFractionDigits: 2, maximumFractionDigits: 2 }, language);
  }

  return formatNumber(
    amount,
    { style: 'currency', currency: currencyCode, currencyDisplay: 'code' },
    language
  );
};

export const formatDate = (value, options = {}, language) => {
  const date = toDate(value);
  if (date === null) {
    return '';
  }

  try {
    return new Intl.DateTimeFormat(getLocale(language), options).format(date);
  } catch (e) {
    return '';
  }
};
