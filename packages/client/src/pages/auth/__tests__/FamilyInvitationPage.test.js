import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { toaster } from 'baseui/toast';

import FamilyInvitationPage from '../FamilyInvitationPage';
import { ACCEPT_FAMILY_INVITATION_MUTATION } from '../../../gql/family';
import { useAuth } from '../../../contexts/AuthContext';
import {
  renderAuthPage, t, tPl, useLanguage, resetLanguage,
} from '../../../test-utils/auth-page';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext');

const accept = {
  query: ACCEPT_FAMILY_INVITATION_MUTATION,
  variables: { token: 'abc.def.ghi' },
};
const success = { data: { acceptFamilyInvitation: { id: 'fam-1', name: 'Kowalscy' } } };
// a server response carries the code as plain JSON; MockedProvider drops it from a GraphQLError instance
const failure = code => ({ errors: [{ message: 'rejected', extensions: { code } }] });

const renderPage = (mocks, entry = '/auth/family-invitation?token=abc.def.ghi') => renderAuthPage({
  path: '/auth/family-invitation',
  entry,
  element: <FamilyInvitationPage />,
  mocks,
  stubs: { '/family': 'FAMILY PAGE', '/login': 'LOGIN PAGE', '/': 'HOME PAGE' },
});

describe('FamilyInvitationPage', () => {
  let refetchUser;

  beforeEach(() => {
    jest.clearAllMocks();
    refetchUser = jest.fn().mockResolvedValue();
    useAuth.mockReturnValue({ isAuthenticated: true, refetchUser });
  });
  afterEach(() => {
    jest.useRealTimers();
    return resetLanguage();
  });

  it('accepts the invitation once, refreshes the user and goes to the family page', async () => {
    const result = jest.fn(() => success);
    renderPage([{ request: accept, result }]);

    expect(screen.getByText(t('auth.familyInvitation.working'))).toBeInTheDocument();
    expect(await screen.findByText(t('auth.familyInvitation.successTitle'))).toBeInTheDocument();
    expect(toaster.positive).toHaveBeenCalledWith(t('auth.familyInvitation.toast'));
    expect(refetchUser).toHaveBeenCalledTimes(1);
    expect(result).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('FAMILY PAGE', {}, { timeout: 3000 })).toBeInTheDocument();
  });

  it.each([
    ['TOKEN_EXPIRED'],
    ['INVALID_TOKEN'],
    ['FORBIDDEN'],
    ['ALREADY_IN_FAMILY'],
    ['FAMILY_NOT_FOUND'],
  ])('shows a readable message for %s and stays on the page', async code => {
    renderPage([{ request: accept, result: failure(code) }]);

    expect(await screen.findByText(t(`auth.familyInvitation.errors.${code}`))).toBeInTheDocument();
    expect(screen.getByText(t('auth.familyInvitation.failTitle'))).toBeInTheDocument();
    expect(refetchUser).not.toHaveBeenCalled();
  });

  it('shows the message in Polish', async () => {
    renderPage([{ request: accept, result: failure('TOKEN_EXPIRED') }]);
    await screen.findByText(t('auth.familyInvitation.errors.TOKEN_EXPIRED'));

    await useLanguage('pl');

    expect(screen.getByText(tPl('auth.familyInvitation.errors.TOKEN_EXPIRED'))).toBeInTheDocument();
  });

  it('falls back to a general message for an unknown error', async () => {
    renderPage([{ request: accept, result: failure('SOMETHING_ELSE') }]);

    expect(await screen.findByText(t('auth.familyInvitation.errors.generic'))).toBeInTheDocument();
  });

  it('asks a signed-out visitor to sign in, stays on the page and sends nothing', async () => {
    useAuth.mockReturnValue({ isAuthenticated: false, refetchUser });
    const result = jest.fn(() => success);
    renderPage([{ request: accept, result }]);

    expect(screen.getByText(t('auth.familyInvitation.signInTitle'))).toBeInTheDocument();
    expect(screen.getByText(t('auth.familyInvitation.signInText'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('auth.familyInvitation.signIn') }));
    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument();
    await waitFor(() => expect(result).not.toHaveBeenCalled());
  });

  it('explains a link without a token', () => {
    renderPage([], '/auth/family-invitation');

    expect(screen.getByText(t('auth.familyInvitation.missingToken'))).toBeInTheDocument();
  });
});
