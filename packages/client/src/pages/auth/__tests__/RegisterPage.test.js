import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { toaster } from 'baseui/toast';

import RegisterPage from '../RegisterPage';
import { REGISTER_MUTATION } from '../../../gql/auth';
import {
  renderAuthPage, fillField, t, tPl, useLanguage, resetLanguage,
} from '../../../test-utils/auth-page';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));

const input = {
  firstName: 'Ann', lastName: 'Kowalska', middleName: '', email: 'ann@example.com', password: 'secret-123',
};
const registerMock = result => ({ request: { query: REGISTER_MUTATION, variables: { input } }, ...result });

const renderPage = mocks => renderAuthPage({
  path: '/auth/register',
  element: <RegisterPage />,
  mocks,
  stubs: { '/auth/login': 'LOGIN PAGE' },
});

const fillForm = () => {
  fillField('auth.fields.firstNamePlaceholder', 'firstName', input.firstName);
  fillField('auth.fields.lastNamePlaceholder', 'lastName', input.lastName);
  fillField('auth.fields.emailPlaceholder', 'email', input.email);
  fillField('auth.fields.passwordPlaceholderMin8', 'password', input.password);
  fillField('auth.fields.confirmPasswordPlaceholder', 'confirmPassword', input.password);
  fireEvent.click(screen.getByRole('button', { name: t('auth.register.button') }));
};

describe('RegisterPage', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(resetLanguage);

  it('renders the form in English and in Polish', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: t('auth.register.title') })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(t('auth.fields.emailPlaceholder'))).toBeInTheDocument();

    await useLanguage('pl');

    expect(screen.getByRole('heading', { name: tPl('auth.register.title') })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: t('auth.register.title') })).not.toBeInTheDocument();
  });

  it('shows validation messages for an empty form and for passwords that differ', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: t('auth.register.button') }));
    expect(await screen.findByText(t('auth.validation.firstNameRequired'))).toBeInTheDocument();
    expect(screen.getByText(t('auth.validation.emailRequired'))).toBeInTheDocument();

    fillField('auth.fields.passwordPlaceholderMin8', 'password', 'secret-123');
    fillField('auth.fields.confirmPasswordPlaceholder', 'confirmPassword', 'secret-456');
    fireEvent.click(screen.getByRole('button', { name: t('auth.register.button') }));
    expect(await screen.findByText(t('auth.validation.passwordsMustMatch'))).toBeInTheDocument();
  });

  it('refuses a password shorter than the server accepts', async () => {
    renderPage();

    fillField('auth.fields.passwordPlaceholderMin8', 'password', 'short-7');
    fireEvent.click(screen.getByRole('button', { name: t('auth.register.button') }));

    expect(await screen.findByText('Minimum 8 characters')).toBeInTheDocument();
  });

  it('registers, shows the server message and goes to the login page', async () => {
    renderPage([registerMock({ result: { data: { register: { success: true, message: 'Check your email' } } } })]);

    fillForm();

    expect(await screen.findByText('LOGIN PAGE')).toBeInTheDocument();
    expect(toaster.positive).toHaveBeenCalledWith('Check your email');
  });

  it('stays on the page and says so when the address is already registered', async () => {
    renderPage([registerMock({ result: { errors: [new GraphQLError('User with this email already exists')] } })]);

    fillForm();

    await waitFor(() => expect(toaster.negative).toHaveBeenCalledWith(t('auth.register.toastExists')));
    expect(screen.queryByText('LOGIN PAGE')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: t('auth.register.title') })).toBeInTheDocument();
  });

  it('stays on the page with a general message when the server cannot be reached', async () => {
    renderPage([registerMock({ error: new Error('Failed to fetch') })]);

    fillForm();

    await waitFor(() => expect(toaster.negative).toHaveBeenCalledWith(t('auth.register.failed')));
    expect(screen.queryByText('LOGIN PAGE')).not.toBeInTheDocument();
  });
});
