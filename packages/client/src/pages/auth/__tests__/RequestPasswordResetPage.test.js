import React from 'react';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { toaster } from 'baseui/toast';

import RequestPasswordResetPage from '../RequestPasswordResetPage';
import { REQUEST_PASSWORD_RESET } from '../../../gql/auth';
import {
  renderAuthPage, fillField, t, tPl, useLanguage, resetLanguage,
} from '../../../test-utils/auth-page';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));

const request = { query: REQUEST_PASSWORD_RESET, variables: { email: 'ann@example.com' } };

const renderPage = mocks => renderAuthPage({
  path: '/auth/request-reset',
  element: <RequestPasswordResetPage />,
  mocks,
  stubs: { '/auth/login': 'LOGIN PAGE' },
});

const submit = () => {
  fillField('auth.fields.emailPlaceholder', 'email', 'ann@example.com');
  fireEvent.click(screen.getByRole('button', { name: t('auth.requestReset.button') }));
};

describe('RequestPasswordResetPage', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    jest.useRealTimers();
    return resetLanguage();
  });

  it('renders the form in English and in Polish', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: t('auth.requestReset.title') })).toBeInTheDocument();

    await useLanguage('pl');

    expect(screen.getByRole('heading', { name: tPl('auth.requestReset.title') })).toBeInTheDocument();
  });

  it('shows a validation message for an empty or malformed address', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('auth.requestReset.button') }));
    expect(await screen.findByText(t('auth.validation.emailRequired'))).toBeInTheDocument();

    fillField('auth.fields.emailPlaceholder', 'email', 'nope');
    fireEvent.click(screen.getByRole('button', { name: t('auth.requestReset.button') }));
    expect(await screen.findByText(t('auth.validation.emailInvalid'))).toBeInTheDocument();
  });

  it('sends the request, confirms it and returns to the login page after a moment', async () => {
    renderPage([{ request, result: { data: { requestPasswordReset: true } } }]);
    jest.useFakeTimers();

    submit();

    await waitFor(() => expect(toaster.positive).toHaveBeenCalledWith(t('auth.requestReset.sent')));
    expect(screen.queryByText('LOGIN PAGE')).not.toBeInTheDocument();
    act(() => jest.advanceTimersByTime(2000));
    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument();
  });

  it('stays on the page and says so when the request fails', async () => {
    renderPage([{ request, result: { errors: [new GraphQLError('Boom')] } }]);

    submit();

    await waitFor(() => expect(toaster.negative).toHaveBeenCalledWith(t('auth.requestReset.failed')));
    expect(toaster.positive).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: t('auth.requestReset.title') })).toBeInTheDocument();
  });
});
