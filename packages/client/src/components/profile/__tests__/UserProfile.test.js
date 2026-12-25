import React from 'react';
import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MockedProvider } from '@apollo/client/testing';

import renderWithI18n from '../../../test-utils/render-with-i18n';
import UserProfile from '../UserProfile';

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      firstName: 'Anna',
      lastName: 'Kowalska',
      email: 'anna@example.com',
      isEmailVerified: true,
      telegram: { isLinked: false },
    },
    logout: jest.fn(),
    refetchUser: jest.fn(),
  }),
}));

describe('UserProfile', () => {
  it('offers the language switcher next to the personal settings', () => {
    renderWithI18n(
      <MockedProvider mocks={[]} addTypename={false}>
        <MemoryRouter>
          <UserProfile isOpen onClose={() => {}} />
        </MemoryRouter>
      </MockedProvider>
    );

    expect(screen.getByText('Personal Settings')).toBeInTheDocument();
    expect(screen.getByText('Language')).toBeInTheDocument();
  });
});
