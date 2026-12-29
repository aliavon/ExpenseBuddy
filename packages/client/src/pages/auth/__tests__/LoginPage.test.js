import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { toaster } from 'baseui/toast';

import LoginPage from '../LoginPage';
import { useAuth } from '../../../contexts/AuthContext';
import {
  renderAuthPage, fillField, t, tPl, useLanguage, resetLanguage,
} from '../../../test-utils/auth-page';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext');

const renderPage = () => renderAuthPage({
  path: '/login',
  element: <LoginPage />,
  stubs: { '/add': 'ADD PAGE' },
});

const signIn = (password = 'secret1') => {
  fillField('auth.fields.emailPlaceholder', 'email', 'ann@example.com');
  fireEvent.change(screen.getByPlaceholderText(t('auth.fields.passwordPlaceholder')), {
    target: { name: 'password', value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: t('auth.signIn.button') }));
};

describe('LoginPage', () => {
  let login;

  beforeEach(() => {
    jest.clearAllMocks();
    login = jest.fn();
    useAuth.mockReturnValue({ login, isAuthenticated: false, isLoading: false });
  });
  afterEach(resetLanguage);

  it('renders the form in English and in Polish', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: t('auth.signIn.title') })).toBeInTheDocument();

    await useLanguage('pl');

    expect(screen.getByRole('heading', { name: tPl('auth.signIn.title') })).toBeInTheDocument();
  });

  it('shows validation messages for an empty form and a malformed address', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('auth.signIn.button') }));
    expect(await screen.findByText(t('auth.validation.emailRequired'))).toBeInTheDocument();
    expect(screen.getByText(t('auth.validation.passwordRequired'))).toBeInTheDocument();

    fillField('auth.fields.emailPlaceholder', 'email', 'not-an-address');
    fireEvent.click(screen.getByRole('button', { name: t('auth.signIn.button') }));
    expect(await screen.findByText(t('auth.validation.emailInvalid'))).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('signs in with the typed credentials and goes to the main page', async () => {
    login.mockResolvedValue({});
    renderPage();

    signIn();

    expect(await screen.findByText('ADD PAGE')).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith('ann@example.com', 'secret1');
  });

  it('stays on the page and shows the message when the credentials are wrong', async () => {
    login.mockRejectedValue({
      graphQLErrors: [{ message: 'Invalid email or password', extensions: { code: 'INVALID_CREDENTIALS' } }],
    });
    renderPage();

    signIn('wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent(t('auth.signIn.invalidCredentials'));
    expect(screen.queryByText('ADD PAGE')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: t('auth.signIn.button') })).toBeEnabled());
  });

  it('leaves the page for an already signed-in user', async () => {
    useAuth.mockReturnValue({ login, isAuthenticated: true, isLoading: false });
    renderPage();

    expect(await screen.findByText('ADD PAGE')).toBeInTheDocument();
    expect(toaster.negative).not.toHaveBeenCalled();
  });
});
