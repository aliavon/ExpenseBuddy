import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';
import { toaster } from 'baseui/toast';

import i18n from '../../../i18n';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import { UPDATE_LANGUAGE_MUTATION } from '../../../gql/auth';
import LanguageSelect from '../LanguageSelect';

let mockUser = null;

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

jest.mock('baseui/toast', () => ({
  ...jest.requireActual('baseui/toast'),
  toaster: { positive: jest.fn(), negative: jest.fn(), info: jest.fn() },
}));

// A native select keeps the interaction simple; the real baseui Select needs a popover.
jest.mock('baseui/select', () => ({
  Select: ({ options, value, onChange, 'aria-label': ariaLabel }) => (
    <select
      aria-label={ariaLabel}
      value={value[0]?.id}
      onChange={e => onChange({ value: options.filter(o => o.id === e.target.value) })}
    >
      {options.map(o => (
        <option key={o.id} value={o.id}>{o.label}</option>
      ))}
    </select>
  ),
}));

const saveMock = (language, result) => ({
  request: {
    query: UPDATE_LANGUAGE_MUTATION,
    variables: { user: { id: 'user-1', language } },
  },
  ...result,
});

describe('LanguageSelect', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.localStorage.clear();
    mockUser = null;
  });

  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('offers English and Polski', () => {
    renderWithI18n(
      <MockedProvider mocks={[]} addTypename={false}><LanguageSelect /></MockedProvider>
    );

    expect(screen.getByRole('option', { name: 'English' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Polski' })).toBeInTheDocument();
  });

  it('saves the choice of a signed-in user and switches the UI', async () => {
    mockUser = { id: 'user-1' };
    const resultFn = jest.fn(() => ({ data: { updateUser: { id: 'user-1', language: 'pl' } } }));

    renderWithI18n(
      <MockedProvider mocks={[saveMock('pl', { result: resultFn })]} addTypename={false}>
        <LanguageSelect />
      </MockedProvider>
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pl' } });

    await waitFor(() => expect(resultFn).toHaveBeenCalledTimes(1));
    expect(i18n.language).toBe('pl');
    expect(window.localStorage.getItem('language')).toBe('pl');
    expect(toaster.negative).not.toHaveBeenCalled();
  });

  it('does not call updateUser when nobody is signed in', async () => {
    const resultFn = jest.fn(() => ({ data: { updateUser: { id: 'user-1', language: 'pl' } } }));

    renderWithI18n(
      <MockedProvider mocks={[saveMock('pl', { result: resultFn })]} addTypename={false}>
        <LanguageSelect />
      </MockedProvider>
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pl' } });

    await waitFor(() => expect(i18n.language).toBe('pl'));
    expect(resultFn).not.toHaveBeenCalled();
    expect(toaster.negative).not.toHaveBeenCalled();
  });

  it('keeps the new language and shows one toast when saving fails', async () => {
    mockUser = { id: 'user-1' };

    renderWithI18n(
      <MockedProvider
        mocks={[saveMock('pl', { error: new Error('network down') })]}
        addTypename={false}
      >
        <LanguageSelect />
      </MockedProvider>
    );
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pl' } });

    await waitFor(() => expect(toaster.negative).toHaveBeenCalledTimes(1));
    expect(toaster.negative).toHaveBeenCalledWith('Nie udało się zapisać preferowanego języka');
    expect(i18n.language).toBe('pl');
  });
});
