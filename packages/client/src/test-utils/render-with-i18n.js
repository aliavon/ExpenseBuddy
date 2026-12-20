import React from 'react';
import { render } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';

import i18n from '../i18n';

// Renders with English active so assertions can match English copy regardless of the jsdom locale.
export const renderWithI18n = (ui, options) => {
  i18n.changeLanguage('en');
  const Wrapper = ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
  return render(ui, { wrapper: Wrapper, ...options });
};

export default renderWithI18n;
