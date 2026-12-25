import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import i18n from '../../i18n';
import useDatePickerFormat from '../use-date-picker-format';

const wrapper = ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;

describe('useDatePickerFormat', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('follows the active language and joins two masks for a range', async () => {
    const { result } = renderHook(
      () => ({ single: useDatePickerFormat(), range: useDatePickerFormat({ range: true }) }),
      { wrapper }
    );
    expect(result.current.single).toEqual({ formatString: 'MM/dd/yyyy', mask: '99/99/9999' });
    expect(result.current.range.mask).toBe('99/99/9999 – 99/99/9999');

    await act(() => i18n.changeLanguage('pl'));

    expect(result.current.single).toEqual({ formatString: 'dd.MM.yyyy', mask: '99.99.9999' });
    expect(result.current.range.mask).toBe('99.99.9999 – 99.99.9999');
  });
});
