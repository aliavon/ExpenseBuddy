import React from 'react';
import { act, screen } from '@testing-library/react';

import i18n from '../../../i18n';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import UserProfileHeader from '../UserProfileHeader';
import FamilyInfoSection from '../FamilyInfoSection';
import PersonalSettingsButtons from '../PersonalSettingsButtons';
import LogoutConfirmModal from '../LogoutConfirmModal';
import EditProfileModal from '../EditProfileModal';
import ChangePasswordModal from '../ChangePasswordModal';
import ChangeEmailModal from '../ChangeEmailModal';

const user = {
  firstName: 'Anna',
  lastName: 'Kowalska',
  email: 'anna@example.com',
  isEmailVerified: false,
  roleInFamily: 'OWNER',
  family: { id: 'f1' },
};
const noop = () => {};

describe('profile translation', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('shows Polish in the profile view with pl', async () => {
    renderWithI18n(
      <>
        <UserProfileHeader user={user} onLogoutClick={noop} />
        <FamilyInfoSection user={user} onDashboardClick={noop} />
        <PersonalSettingsButtons
          onEditProfileClick={noop}
          onChangePasswordClick={noop}
          onChangeEmailClick={noop}
        />
      </>
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Wyloguj')).toBeInTheDocument();
    expect(screen.getByText('⚠️ Niezweryfikowany')).toBeInTheDocument();
    expect(screen.getByText('Obecna rodzina')).toBeInTheDocument();
    expect(screen.getByText('Twoja rola: Właściciel')).toBeInTheDocument();
    expect(screen.getByText('Ustawienia osobiste')).toBeInTheDocument();
    expect(screen.getByText('🔒 Zmień hasło')).toBeInTheDocument();
  });

  it('shows Polish in the logout modal with pl', async () => {
    renderWithI18n(<LogoutConfirmModal isOpen onClose={noop} onConfirm={noop} />);
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Potwierdź wylogowanie')).toBeInTheDocument();
    expect(screen.getByText('Anuluj')).toBeInTheDocument();
  });

  it('shows Polish in the edit profile modal with pl', async () => {
    renderWithI18n(
      <EditProfileModal
        isOpen
        onClose={noop}
        profileData={{ firstName: 'Anna', lastName: 'K', middleName: '' }}
        onProfileChange={noop}
        onSave={noop}
      />
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Edytuj dane osobowe')).toBeInTheDocument();
    expect(screen.getByText('Zapisz zmiany')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Wpisz imię...')).toBeInTheDocument();
  });

  it('shows Polish validation in the change password modal with pl', async () => {
    renderWithI18n(
      <ChangePasswordModal
        isOpen
        onClose={noop}
        passwordData={{ currentPassword: 'a', newPassword: 'abc', confirmPassword: 'abd' }}
        onPasswordChange={noop}
        onSave={noop}
      />
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Hasła nie są takie same')).toBeInTheDocument();
    expect(screen.getByText('Hasło musi mieć co najmniej 8 znaków')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Wpisz nowe hasło (min. 8 znaków)...')).toBeInTheDocument();
  });

  it('shows Polish in the change email modal with pl', async () => {
    renderWithI18n(
      <ChangeEmailModal
        isOpen
        onClose={noop}
        user={user}
        emailData={{ newEmail: '', currentPassword: '' }}
        onEmailChange={noop}
        onSave={noop}
      />
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getAllByText('Zmień adres e-mail').length).toBeGreaterThan(0);
    expect(screen.getByText('Obecny adres e-mail')).toBeInTheDocument();
    expect(screen.getByText(/⚠️ Niezweryfikowany/)).toBeInTheDocument();
  });
});
