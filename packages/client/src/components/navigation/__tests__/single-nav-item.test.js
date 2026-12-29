// SEPARATE TEST FILE TO ACHIEVE 100% COVERAGE FOR return null LINE
// This tests the exact condition: if (navItems.length === 1) return null;

import React from 'react';
import { render } from '@testing-library/react';

jest.mock('react-router-dom', () => ({
  useLocation: jest.fn(() => ({ pathname: '/test' })),
  useNavigate: jest.fn(() => jest.fn()),
}));

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: jest.fn(() => ({
    user: { id: '1', firstName: 'Test', lastName: 'User', familyId: 'family-1' },
    logout: jest.fn(),
  })),
}));

jest.mock('baseui/side-navigation', () => ({
  Navigation: () => null,
}));

jest.mock('baseui/block', () => ({
  Block: ({ children }) => children,
}));

jest.mock('baseui/button', () => ({
  Button: () => null,
  SIZE: { compact: 'compact' },
}));

jest.mock('baseui/typography', () => ({
  LabelMedium: () => null,
  ParagraphSmall: () => null,
}));

jest.mock('baseui/avatar', () => ({
  Avatar: () => null,
}));

jest.mock('baseui/toast', () => ({
  toaster: { positive: jest.fn(), negative: jest.fn() },
}));

jest.mock('../../profile/UserProfile', () => () => null);

jest.mock('../constants', () => ({
  navItems: [{ title: 'Single Item', itemId: '/single' }]
}));

describe('SideNav with single navItem', () => {
  it('returns null when navItems.length === 1', () => {
    const SideNav = require('../index').default;
    
    const { container } = render(React.createElement(SideNav));
    
    expect(container.firstChild).toBeNull();
  });
});
