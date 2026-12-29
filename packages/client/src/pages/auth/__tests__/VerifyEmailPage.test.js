import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { toaster } from 'baseui/toast';

import VerifyEmailPage from '../VerifyEmailPage';
import { VERIFY_EMAIL_MUTATION } from '../../../gql/auth';
import {
  renderAuthPage, t, tPl, useLanguage, resetLanguage,
} from '../../../test-utils/auth-page';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));

const verify = { query: VERIFY_EMAIL_MUTATION, variables: { token: 'abc.def.ghi' } };

const renderPage = (mocks, entry = '/auth/verify-email?token=abc.def.ghi') => renderAuthPage({
  path: '/auth/verify-email',
  entry,
  element: <VerifyEmailPage />,
  mocks,
  stubs: { '/auth/login': 'LOGIN PAGE' },
});

describe('VerifyEmailPage', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(resetLanguage);

  it('renders the waiting state in English and in Polish', async () => {
    renderPage([{ request: verify, result: { data: { verifyEmail: true } }, delay: 500 }]);
    expect(screen.getByText(t('auth.verifyEmail.verifyingTitle'))).toBeInTheDocument();

    await useLanguage('pl');

    expect(screen.getByText(tPl('auth.verifyEmail.verifyingTitle'))).toBeInTheDocument();
    expect(await screen.findByText(tPl('auth.verifyEmail.successTitle'))).toBeInTheDocument();
  });

  it('reports a link without a token as invalid, without calling the server', async () => {
    renderPage([], '/auth/verify-email');

    expect(await screen.findByText(t('auth.verifyEmail.failTitle'))).toBeInTheDocument();
    expect(toaster.negative).toHaveBeenCalledWith(t('auth.verifyEmail.missingToken'));
  });

  it('verifies the token from the link, confirms it and offers the login page', async () => {
    renderPage([{ request: verify, result: { data: { verifyEmail: true } } }]);

    expect(await screen.findByText(t('auth.verifyEmail.successTitle'))).toBeInTheDocument();
    expect(toaster.positive).toHaveBeenCalledWith(t('auth.verifyEmail.successToast'));

    fireEvent.click(screen.getByRole('button', { name: t('auth.verifyEmail.goToLogin') }));
    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument();
  });

  it('shows the failure state and the expiry message when the server rejects the token', async () => {
    renderPage([{ request: verify, result: { errors: [new GraphQLError('Invalid or expired verification token')] } }]);

    expect(await screen.findByText(t('auth.verifyEmail.failTitle'))).toBeInTheDocument();
    await waitFor(() => expect(toaster.negative).toHaveBeenCalledWith(t('auth.verifyEmail.expiredToast')));
    expect(screen.queryByText(t('auth.verifyEmail.successTitle'))).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('auth.verifyEmail.registerAgain') })).toBeInTheDocument();
  });

  it('shows the failure state with the general message on any other error', async () => {
    renderPage([{ request: verify, error: new Error('Failed to fetch') }]);

    expect(await screen.findByText(t('auth.verifyEmail.failTitle'))).toBeInTheDocument();
    expect(toaster.negative).toHaveBeenCalledWith(t('auth.verifyEmail.failedToast'));
  });
});
