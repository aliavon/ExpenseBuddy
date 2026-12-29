import React from 'react';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { toaster } from 'baseui/toast';

import ConfirmEmailChangePage from '../ConfirmEmailChangePage';
import { CONFIRM_EMAIL_CHANGE_MUTATION } from '../../../gql/auth';
import { useAuth } from '../../../contexts/AuthContext';
import {
  renderAuthPage, t, tPl, useLanguage, resetLanguage,
} from '../../../test-utils/auth-page';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext');

const confirm = { query: CONFIRM_EMAIL_CHANGE_MUTATION, variables: { token: 'abc.def.ghi' } };

const renderPage = (mocks, entry = '/auth/confirm-email-change?token=abc.def.ghi') => renderAuthPage({
  path: '/auth/confirm-email-change',
  entry,
  element: <ConfirmEmailChangePage />,
  mocks,
  stubs: { '/login': 'LOGIN PAGE' },
});

describe('ConfirmEmailChangePage', () => {
  let logout;

  beforeEach(() => {
    jest.clearAllMocks();
    logout = jest.fn().mockResolvedValue();
    useAuth.mockReturnValue({ logout });
  });
  afterEach(() => {
    jest.useRealTimers();
    return resetLanguage();
  });

  it('renders the waiting state in English and in Polish', async () => {
    renderPage([{ request: confirm, result: { data: { confirmEmailChange: true } }, delay: 500 }]);
    expect(screen.getByText(t('auth.confirmEmailChange.loadingTitle'))).toBeInTheDocument();

    await useLanguage('pl');

    expect(screen.getByText(tPl('auth.confirmEmailChange.loadingTitle'))).toBeInTheDocument();
    expect(await screen.findByText(tPl('auth.confirmEmailChange.successTitle'))).toBeInTheDocument();
  });

  it('reports a link without a token as invalid, without calling the server', async () => {
    renderPage([], '/auth/confirm-email-change');

    expect(await screen.findByText(t('auth.confirmEmailChange.failTitle'))).toBeInTheDocument();
    expect(screen.getByText(t('auth.confirmEmailChange.missingToken'))).toBeInTheDocument();
    expect(logout).not.toHaveBeenCalled();
  });

  it('confirms the change, signs the user out and goes to the login page after a moment', async () => {
    renderPage([{ request: confirm, result: { data: { confirmEmailChange: true } } }]);
    jest.useFakeTimers();

    expect(await screen.findByText(t('auth.confirmEmailChange.successTitle'))).toBeInTheDocument();
    expect(toaster.positive).toHaveBeenCalledWith(t('auth.confirmEmailChange.successToast'));
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
    act(() => jest.advanceTimersByTime(2000));
    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument();
  });

  it('shows the failure state with the server message and keeps the user signed in', async () => {
    renderPage([{ request: confirm, result: { errors: [new GraphQLError('Invalid or expired email change token')] } }]);

    expect(await screen.findByText(t('auth.confirmEmailChange.failTitle'))).toBeInTheDocument();
    expect(screen.getByText('Invalid or expired email change token')).toBeInTheDocument();
    expect(logout).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: t('auth.confirmEmailChange.goToLogin') }));
    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument();
  });
});
