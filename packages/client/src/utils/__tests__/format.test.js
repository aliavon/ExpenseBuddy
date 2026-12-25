import i18n from '../../i18n';
import { formatDate, formatMoney, formatNumber } from '../format';

// Intl separates groups and currency with non-breaking spaces
const plain = text => text.replace(/[\u00a0\u202f]/g, ' ');

describe('format utils', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  describe('formatMoney', () => {
    it('uses English separators with en', async () => {
      await i18n.changeLanguage('en');

      expect(plain(formatMoney(12345.5, 'PLN'))).toBe('PLN 12,345.50');
    });

    it('uses Polish separators with pl', async () => {
      await i18n.changeLanguage('pl');

      expect(plain(formatMoney(12345.5, 'PLN'))).toBe('12 345,50 PLN');
    });

    it('shows the passed currency code', () => {
      expect(formatMoney(10, 'EUR')).toContain('EUR');
      expect(formatMoney(10, 'USD')).toContain('USD');
    });

    it('formats a plain number when no currency is given', () => {
      expect(formatMoney(5)).toBe('5.00');
    });

    it('returns an empty string for invalid input', () => {
      expect(formatMoney('abc', 'PLN')).toBe('');
      expect(formatMoney(null, 'PLN')).toBe('');
      expect(formatMoney(undefined, 'PLN')).toBe('');
      expect(formatMoney(NaN, 'PLN')).toBe('');
      expect(formatMoney(10, 'not-a-code')).toBe('');
    });
  });

  describe('formatNumber', () => {
    it('follows the active language', async () => {
      expect(plain(formatNumber(1234567.891))).toBe('1,234,567.891');
      await i18n.changeLanguage('pl');
      expect(plain(formatNumber(1234567.891))).toBe('1 234 567,891');
    });

    it('returns an empty string for invalid input', () => {
      expect(formatNumber('')).toBe('');
      expect(formatNumber({})).toBe('');
      expect(formatNumber(true)).toBe('');
    });
  });

  describe('formatDate', () => {
    const date = new Date(2026, 11, 25, 12);

    it('puts the month first with en and the day first with pl', async () => {
      expect(formatDate(date)).toBe('12/25/2026');
      await i18n.changeLanguage('pl');
      expect(formatDate(date)).toBe('25.12.2026');
    });

    it('accepts ISO strings and timestamps', () => {
      expect(formatDate(date.toISOString())).toMatch(/2026/);
      expect(formatDate(date.getTime())).toBe('12/25/2026');
    });

    it('returns an empty string for invalid input', () => {
      expect(formatDate('not a date')).toBe('');
      expect(formatDate(null)).toBe('');
      expect(formatDate(undefined)).toBe('');
      expect(formatDate('')).toBe('');
    });
  });
});
