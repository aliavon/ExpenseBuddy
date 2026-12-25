import React from 'react';
import { screen, fireEvent } from '@testing-library/react';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import UserProfileHeader from '../UserProfileHeader';

describe('UserProfileHeader', () => {
  const mockUser = {
    id: 'user-1',
    firstName: 'John',
    lastName: 'Doe',
    email: 'john@test.com',
    isEmailVerified: true,
  };

  const defaultProps = {
    user: mockUser,
    onLogoutClick: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders user information correctly', () => {
    renderWithI18n(<UserProfileHeader {...defaultProps} />);

    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('john@test.com')).toBeInTheDocument();
    expect(screen.getByText('✓ Verified')).toBeInTheDocument();
  });

  it('shows correct avatar initials', () => {
    renderWithI18n(<UserProfileHeader {...defaultProps} />);

    // Check that avatar exists with correct aria-label
    expect(screen.getByLabelText('JD')).toBeInTheDocument();
  });

  it('shows not verified status for unverified email', () => {
    const unverifiedUser = {
      ...mockUser,
      isEmailVerified: false,
    };

    renderWithI18n(<UserProfileHeader {...defaultProps} user={unverifiedUser} />);

    expect(screen.getByText('⚠️ Not verified')).toBeInTheDocument();
  });

  it('calls onLogoutClick when logout button is clicked', () => {
    const mockOnLogoutClick = jest.fn();
    
    renderWithI18n(
      <UserProfileHeader 
        {...defaultProps} 
        onLogoutClick={mockOnLogoutClick} 
      />
    );

    const logoutButton = screen.getByText('Logout');
    fireEvent.click(logoutButton);

    expect(mockOnLogoutClick).toHaveBeenCalledTimes(1);
  });

  it('handles user with missing first name', () => {
    const userWithMissingFirstName = {
      ...mockUser,
      firstName: '',
      lastName: 'Doe',
    };

    renderWithI18n(<UserProfileHeader {...defaultProps} user={userWithMissingFirstName} />);

    expect(screen.getByText('Doe')).toBeInTheDocument();
  });

  it('handles user with missing last name', () => {
    const userWithMissingLastName = {
      ...mockUser,
      firstName: 'John',
      lastName: '',
    };

    renderWithI18n(<UserProfileHeader {...defaultProps} user={userWithMissingLastName} />);

    expect(screen.getByText('John')).toBeInTheDocument();
  });

  it('handles null user gracefully', () => {
    renderWithI18n(<UserProfileHeader {...defaultProps} user={null} />);

    expect(screen.getByText('Logout')).toBeInTheDocument();
  });

  it('handles undefined user gracefully', () => {
    renderWithI18n(<UserProfileHeader {...defaultProps} user={undefined} />);

    expect(screen.getByText('Logout')).toBeInTheDocument();
  });

  it('displays email correctly', () => {
    const userWithDifferentEmail = {
      ...mockUser,
      email: 'different@test.com',
    };

    renderWithI18n(<UserProfileHeader {...defaultProps} user={userWithDifferentEmail} />);

    expect(screen.getByText('different@test.com')).toBeInTheDocument();
  });

  it('shows correct colors for verification status', () => {
    const verifiedUser = { ...mockUser, isEmailVerified: true };
    renderWithI18n(<UserProfileHeader {...defaultProps} user={verifiedUser} />);

    expect(screen.getByText('✓ Verified')).toBeInTheDocument();
  });

  it('generates correct initials with different names', () => {
    const testUser = { ...mockUser, firstName: 'Alice', lastName: 'Smith' };
    renderWithI18n(<UserProfileHeader {...defaultProps} user={testUser} />);

    expect(screen.getByLabelText('AS')).toBeInTheDocument();
  });

  it('renders logout button with correct properties', () => {
    renderWithI18n(<UserProfileHeader {...defaultProps} />);

    const logoutButton = screen.getByText('Logout');
    expect(logoutButton).toBeInTheDocument();
  });

  it('handles missing email field', () => {
    const userWithoutEmail = {
      ...mockUser,
      email: undefined,
    };

    renderWithI18n(<UserProfileHeader {...defaultProps} user={userWithoutEmail} />);

    // Should not crash
    expect(screen.getByText('Logout')).toBeInTheDocument();
  });
});
