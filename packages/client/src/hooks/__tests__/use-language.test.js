import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import i18n from '../../i18n';
import useLanguage from '../use-language';

const wrapper = ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;

describe('useLanguage', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await i18n.changeLanguage('en');
  });

  it('switches t() to Polish, persists the choice and sets html lang', () => {
    const { result } = renderHook(() => useLanguage(), { wrapper });

    act(() => result.current.setLanguage('pl'));

    expect(result.current.language).toBe('pl');
    expect(i18n.t('common.save')).toBe('Zapisz');
    expect(window.localStorage.getItem('language')).toBe('pl');
    expect(document.documentElement.lang).toBe('pl');
  });

  it('ignores an unsupported code', () => {
    const { result } = renderHook(() => useLanguage(), { wrapper });

    act(() => result.current.setLanguage('de'));

    expect(result.current.language).toBe('en');
    expect(window.localStorage.getItem('language')).toBeNull();
  });

  it('lists the supported languages', () => {
    const { result } = renderHook(() => useLanguage(), { wrapper });
    expect(result.current.supportedLanguages).toEqual(['en', 'pl']);
  });
});

describe('detectLanguage', () => {
  const { detectLanguage } = require('../../i18n');

  beforeEach(() => window.localStorage.clear());
  afterEach(() => jest.restoreAllMocks());

  it('falls back to English when nothing is saved and the browser language is unsupported', () => {
    jest.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['de-DE']);
    expect(detectLanguage()).toBe('en');
  });

  it('uses the browser language when nothing is saved', () => {
    jest.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['pl-PL']);
    expect(detectLanguage()).toBe('pl');
  });

  it('prefers the saved choice over the browser language', () => {
    jest.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['pl-PL']);
    window.localStorage.setItem('language', 'en');
    expect(detectLanguage()).toBe('en');
  });
});
