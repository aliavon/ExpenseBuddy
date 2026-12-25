import React from 'react';
import { LocaleProvider } from 'baseui';

import useLanguage from '../hooks/use-language';
import { getBaseuiLocale } from './baseui-locale';

const BaseuiLocale = ({ children }) => {
  const { language } = useLanguage();

  return <LocaleProvider locale={getBaseuiLocale(language)}>{children}</LocaleProvider>;
};

export default BaseuiLocale;
