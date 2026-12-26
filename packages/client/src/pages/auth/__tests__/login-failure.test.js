import React from 'react';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { MockedProvider } from '@apollo/client/testing';
import { gql } from '@apollo/client';
import { GraphQLError } from 'graphql';

import renderWithI18n from '../../../test-utils/render-with-i18n';
import { AuthProvider } from '../../../contexts/AuthContext';
import LoginPage from '../LoginPage';

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn(), warning: jest.fn(), info: jest.fn() },
}));

const LOGIN_MUTATION = gql`
  mutation Login($input: LoginInput!) {
    login(input: $input) {
      accessToken
      user {
        id
        firstName
        lastName
        middleName
        email
        familyId
        roleInFamily
        language
      }
    }
  }
`;

const REFRESH_MUTATION = gql`
  mutation RefreshToken {
    refreshToken {
      accessToken
    }
  }
`;

// On load the provider tries to restore a session from the refresh cookie; here there is none
const noSession = {
  request: { query: REFRESH_MUTATION },
  result: {
    errors: [new GraphQLError('Invalid refresh token', { extensions: { code: 'INVALID_REFRESH_TOKEN' } })],
  },
};

const variables = { input: { email: 'ann@example.com', password: 'wrong-password' } };

function renderLogin(mock) {
  return renderWithI18n(
    <MockedProvider mocks={[noSession, mock]} addTypename={false}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/add" element={<div>ADD PAGE</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </MockedProvider>
  );
}

async function submit() {
  fireEvent.change(await screen.findByPlaceholderText('Enter your email'), {
    target: { name: 'email', value: 'ann@example.com' },
  });
  fireEvent.change(screen.getByPlaceholderText('Enter password'), {
    target: { name: 'password', value: 'wrong-password' },
  });
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
}

describe('a failed login', () => {
  beforeEach(() => localStorage.clear());

  it('stays on the login page and shows the server message when the credentials are wrong', async () => {
    renderLogin({
      request: { query: LOGIN_MUTATION, variables },
      result: {
        errors: [
          new GraphQLError('Invalid email or password', {
            extensions: { code: 'INVALID_CREDENTIALS' },
          }),
        ],
      },
    });

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(screen.queryByText('ADD PAGE')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter password')).toBeInTheDocument();
    expect(localStorage.getItem('accessToken')).toBeNull();
  });

  it('stays on the login page and shows a message when the server cannot be reached', async () => {
    renderLogin({
      request: { query: LOGIN_MUTATION, variables },
      error: new Error('Failed to fetch'),
    });

    await submit();

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('ADD PAGE')).not.toBeInTheDocument());
    expect(screen.getByPlaceholderText('Enter password')).toBeInTheDocument();
  });

  it('asks for a password reset when the account requires one', async () => {
    renderLogin({
      request: { query: LOGIN_MUTATION, variables },
      result: {
        errors: [
          new GraphQLError('Password reset required', {
            extensions: { code: 'PASSWORD_RESET_REQUIRED' },
          }),
        ],
      },
    });

    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(/reset/i);
    expect(screen.queryByText('ADD PAGE')).not.toBeInTheDocument();
  });
});
