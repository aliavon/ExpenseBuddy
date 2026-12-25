import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import i18n from '../../i18n';
import useFormat from '../use-format';

const wrapper = ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;

describe('useFormat', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('re-renders with the new separators when the language changes', async () => {
    const { result } = renderHook(() => useFormat(), { wrapper });
    expect(result.current.formatNumber(12345.5)).toBe('12,345.5');

    await act(() => i18n.changeLanguage('pl'));

    expect(result.current.formatNumber(12345.5).replace(/\u00a0/g, ' ')).toBe('12 345,5');
  });
});
