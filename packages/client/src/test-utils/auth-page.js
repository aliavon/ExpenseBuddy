import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { MockedProvider } from '@apollo/client/testing';

import i18n from '../i18n';
import renderWithI18n from './render-with-i18n';

// Renders an auth page at its route next to stub pages, so a redirect shows up as the stub's text.
export const renderAuthPage = ({ path, entry = path, element, mocks = [], stubs = {} }) => renderWithI18n(
  <MockedProvider mocks={mocks} addTypename={false}>
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path={path} element={element} />
        {Object.entries(stubs).map(([stubPath, text]) => (
          <Route
            key={stubPath} path={stubPath}
            element={<div>{text}</div>} />
        ))}
      </Routes>
    </MemoryRouter>
  </MockedProvider>
);

// English copy for the active English render, Polish copy for the same key
export const t = key => i18n.t(key, { lng: 'en' });
export const tPl = (key, options) => i18n.t(key, { lng: 'pl', ...options });

export const useLanguage = lng => act(() => i18n.changeLanguage(lng));

export const resetLanguage = () => act(() => i18n.changeLanguage('en'));

// Types into the field with the translated placeholder; name is the Formik field name
export const fillField = (placeholderKey, name, value) => fireEvent.change(
  screen.getByPlaceholderText(t(placeholderKey)),
  { target: { name, value } }
);
