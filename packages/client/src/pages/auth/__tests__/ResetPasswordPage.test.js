import React from 'react';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { toaster } from 'baseui/toast';

import ResetPasswordPage from '../ResetPasswordPage';
import { RESET_PASSWORD } from '../../../gql/auth';
import {
  renderAuthPage, fillField, t, tPl, useLanguage, resetLanguage,
} from '../../../test-utils/auth-page';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));

const request = { query: RESET_PASSWORD, variables: { input: { token: 'abc.def.ghi', newPassword: 'new-secret' } } };

const renderPage = (mocks, entry = '/auth/reset/abc.def.ghi') => renderAuthPage({
  path: '/auth/reset/:token',
  entry,
  element: <ResetPasswordPage />,
  mocks,
  stubs: { '/auth/login': 'LOGIN PAGE' },
});

const submit = (confirm = 'new-secret') => {
  fillField('auth.fields.newPasswordPlaceholder', 'newPassword', 'new-secret');
  fillField('auth.fields.confirmNewPasswordPlaceholder', 'confirmPassword', confirm);
  fireEvent.click(screen.getByRole('button', { name: t('auth.resetPassword.button') }));
};

describe('ResetPasswordPage', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    jest.useRealTimers();
    return resetLanguage();
  });

  it('renders the form in English and in Polish', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: t('auth.resetPassword.title') })).toBeInTheDocument();

    await useLanguage('pl');

    expect(screen.getByRole('heading', { name: tPl('auth.resetPassword.title') })).toBeInTheDocument();
  });

  it('shows validation messages for an empty form and for passwords that differ', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('auth.resetPassword.button') }));
    expect(await screen.findByText(t('auth.validation.newPasswordRequired'))).toBeInTheDocument();

    submit('another-secret');
    expect(await screen.findByText(t('auth.validation.passwordsMustMatch'))).toBeInTheDocument();
  });

  it('sends the token from the link with the new password and returns to the login page', async () => {
    renderPage([{ request, result: { data: { resetPassword: true } } }]);
    jest.useFakeTimers();

    submit();

    await waitFor(() => expect(toaster.positive).toHaveBeenCalledWith(t('auth.resetPassword.success')));
    act(() => jest.advanceTimersByTime(2000));
    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument();
  });

  it('says the link has expired when the server rejects the token, and stays on the page', async () => {
    renderPage([{ request, result: { errors: [new GraphQLError('Invalid or expired reset token')] } }]);

    submit();

    await waitFor(() => expect(toaster.negative).toHaveBeenCalledWith(t('auth.resetPassword.expired')));
    expect(screen.queryByText('LOGIN PAGE')).not.toBeInTheDocument();
  });

  it('says it failed on any other error', async () => {
    renderPage([{ request, error: new Error('Failed to fetch') }]);

    submit();

    await waitFor(() => expect(toaster.negative).toHaveBeenCalledWith(t('auth.resetPassword.failed')));
  });

  it('sends a visitor without a token to the login page', async () => {
    renderAuthPage({
      path: '/auth/reset',
      element: <ResetPasswordPage />,
      stubs: { '/auth/login': 'LOGIN PAGE' },
    });

    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument();
    expect(toaster.negative).toHaveBeenCalledWith(t('auth.resetPassword.invalidToken'));
  });
});
