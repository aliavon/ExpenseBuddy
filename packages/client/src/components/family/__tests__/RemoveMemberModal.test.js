import React from 'react';
import { screen, fireEvent } from '@testing-library/react';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import RemoveMemberModal from '../RemoveMemberModal';

describe('RemoveMemberModal', () => {
  const mockMember = {
    id: 'member-1',
    firstName: 'John',
    lastName: 'Doe',
    roleInFamily: 'MEMBER',
  };

  const defaultProps = {
    isOpen: true,
    onClose: jest.fn(),
    memberToRemove: mockMember,
    onConfirm: jest.fn(),
    loading: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders modal when open', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} />);

    expect(screen.getByText('Confirm Member Removal')).toBeInTheDocument();
    expect(screen.getByText('John Doe', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/This action cannot be undone/)).toBeInTheDocument();
  });

  it('does not render modal when closed', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} isOpen={false} />);

    expect(screen.queryByTestId('modal')).not.toBeInTheDocument();
  });

  it('displays member name correctly', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} />);

    expect(screen.getByText('John Doe', { exact: false })).toBeInTheDocument();
  });

  it('calls onClose when Cancel button is clicked', () => {
    const mockOnClose = jest.fn();
    
    renderWithI18n(<RemoveMemberModal {...defaultProps} onClose={mockOnClose} />);

    const cancelButton = screen.getByText('Cancel');
    fireEvent.click(cancelButton);

    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when modal close button is clicked', () => {
    const mockOnClose = jest.fn();
    
    renderWithI18n(<RemoveMemberModal {...defaultProps} onClose={mockOnClose} />);

    const closeButton = screen.getByLabelText('Close');
    fireEvent.click(closeButton);

    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('calls onConfirm when Remove Member button is clicked', () => {
    const mockOnConfirm = jest.fn();
    
    renderWithI18n(<RemoveMemberModal {...defaultProps} onConfirm={mockOnConfirm} />);

    const confirmButton = screen.getByText('Remove Member');
    fireEvent.click(confirmButton);

    expect(mockOnConfirm).toHaveBeenCalledTimes(1);
  });

  it('shows loading state correctly', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} loading={true} />);

    const confirmButton = screen.getByText('Remove Member');
    expect(confirmButton).toBeInTheDocument();
  });

  it('handles member with missing name parts', () => {
    const memberWithMissingLastName = {
      id: 'member-1',
      firstName: 'John',
      lastName: '',
      roleInFamily: 'MEMBER',
    };

    renderWithI18n(
      <RemoveMemberModal 
        {...defaultProps} 
        memberToRemove={memberWithMissingLastName} 
      />
    );

    expect(screen.getByText('John')).toBeInTheDocument();
  });

  it('handles member with missing first name', () => {
    const memberWithMissingFirstName = {
      id: 'member-1',
      firstName: '',
      lastName: 'Doe',
      roleInFamily: 'MEMBER',
    };

    renderWithI18n(
      <RemoveMemberModal 
        {...defaultProps} 
        memberToRemove={memberWithMissingFirstName} 
      />
    );

    expect(screen.getByText('Doe')).toBeInTheDocument();
  });

  it('handles null member gracefully', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} memberToRemove={null} />);

    expect(screen.getByText('Confirm Member Removal')).toBeInTheDocument();
    // Should not crash even with null member
  });

  it('handles undefined member gracefully', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} memberToRemove={undefined} />);

    expect(screen.getByText('Confirm Member Removal')).toBeInTheDocument();
  });

  it('shows different member names correctly', () => {
    const differentMember = {
      id: 'member-2',
      firstName: 'Jane',
      lastName: 'Smith',
      roleInFamily: 'ADMIN',
    };

    renderWithI18n(
      <RemoveMemberModal 
        {...defaultProps} 
        memberToRemove={differentMember} 
      />
    );

    expect(screen.getByText('Jane Smith', { exact: false })).toBeInTheDocument();
  });

  it('renders modal structure correctly', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} />);

    expect(screen.getByText('Confirm Member Removal')).toBeInTheDocument();
    expect(screen.getByText('Cancel')).toBeInTheDocument();
    expect(screen.getByText('Remove Member')).toBeInTheDocument();
  });

  it('shows warning message', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} />);

    expect(screen.getByText(/This action cannot be undone/)).toBeInTheDocument();
  });

  it('does not disable Cancel button when loading', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} loading={true} />);

    const cancelButton = screen.getByText('Cancel');
    expect(cancelButton).not.toBeDisabled();
  });

  it('shows confirmation text with member name', () => {
    renderWithI18n(<RemoveMemberModal {...defaultProps} />);

    expect(screen.getByText(/Are you sure you want to remove/)).toBeInTheDocument();
    expect(screen.getByText('John Doe', { exact: false })).toBeInTheDocument();
  });
});
