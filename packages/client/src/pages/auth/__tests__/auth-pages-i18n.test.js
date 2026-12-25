import React from 'react';
import { act, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MockedProvider } from '@apollo/client/testing';

import i18n from '../../../i18n';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import LoginPage from '../LoginPage';
import RegisterPage from '../RegisterPage';
import RequestPasswordResetPage from '../RequestPasswordResetPage';
import { useAuth } from '../../../contexts/AuthContext';

jest.mock('../../../contexts/AuthContext');

const renderPage = Page =>
  renderWithI18n(
    <MockedProvider mocks={[]}>
      <MemoryRouter>
        <Page />
      </MemoryRouter>
    </MockedProvider>
  );

describe('auth pages translation', () => {
  beforeEach(() => {
    useAuth.mockReturnValue({ login: jest.fn(), isAuthenticated: false, isLoading: false });
  });

  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('LoginPage shows English text with en', () => {
    renderPage(LoginPage);

    expect(screen.getByText('Sign in to access your ExpenseBuddy data')).toBeInTheDocument();
    expect(screen.getByText('Email Address')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter password')).toBeInTheDocument();
    expect(screen.getByText('Forgot your password?')).toBeInTheDocument();
    expect(screen.getByText('Create Account')).toBeInTheDocument();
  });

  it('LoginPage shows Polish text with pl', async () => {
    renderPage(LoginPage);
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Logowanie')).toBeInTheDocument();
    expect(screen.getByText('Adres e-mail')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Wpisz hasło')).toBeInTheDocument();
    expect(screen.getByText('Nie pamiętasz hasła?')).toBeInTheDocument();
    expect(screen.getByText('Utwórz konto')).toBeInTheDocument();
    expect(screen.queryByText('Forgot your password?')).not.toBeInTheDocument();
  });

  it('RegisterPage shows English text with en', () => {
    renderPage(RegisterPage);

    expect(screen.getByText('Personal Information')).toBeInTheDocument();
    expect(screen.getByText('First Name')).toBeInTheDocument();
    expect(screen.getByText('Middle Name (Optional)')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Confirm your password')).toBeInTheDocument();
    expect(screen.getByText('Already have an account?')).toBeInTheDocument();
  });

  it('RegisterPage shows Polish text with pl', async () => {
    renderPage(RegisterPage);
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Dane osobowe')).toBeInTheDocument();
    expect(screen.getByText('Imię')).toBeInTheDocument();
    expect(screen.getByText('Drugie imię (opcjonalnie)')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Potwierdź swoje hasło')).toBeInTheDocument();
    expect(screen.getByText('Masz już konto?')).toBeInTheDocument();
  });

  it('RequestPasswordResetPage shows Polish text with pl', async () => {
    renderPage(RequestPasswordResetPage);
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Resetowanie hasła')).toBeInTheDocument();
    expect(screen.getByText('Wyślij instrukcję resetowania')).toBeInTheDocument();
  });
});

describe('auth pages language switcher', () => {
  beforeEach(() => {
    useAuth.mockReturnValue({ login: jest.fn(), isAuthenticated: false, isLoading: false });
  });

  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it.each([
    ['LoginPage', LoginPage],
    ['RegisterPage', RegisterPage],
  ])('%s shows the language switcher before sign-in', (name, Page) => {
    renderPage(Page);

    expect(screen.getByText('English')).toBeInTheDocument();
  });
});
