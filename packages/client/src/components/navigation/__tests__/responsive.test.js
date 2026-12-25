import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';

import SideNav from '../index';
import i18n from '../../../i18n';
import { installViewport } from '../../../test-utils/mock-viewport';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: '/add' }),
  useNavigate: () => mockNavigate,
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { firstName: 'A', lastName: 'B', familyId: 'f', roleInFamily: 'OWNER' },
    logout: jest.fn(),
  }),
}));
jest.mock('baseui/drawer', () => ({
  ANCHOR: { left: 'left' },
  Drawer: ({ isOpen, children }) => (isOpen ? <div testid="drawer">{children}</div> : null),
}));
jest.mock('baseui/side-navigation', () => ({
  Navigation: ({ items, onChange }) => (
    <div>
      {items.map(item => (
        <button key={item.itemId} onClick={event => onChange({ event, item })}>
          {item.title}
        </button>
      ))}
    </div>
  ),
}));
jest.mock('baseui/block', () => ({
  Block: ({ children, onClick, testid }) => (
    <div testid={testid} onClick={onClick}>{children}</div>
  ),
}));
jest.mock('baseui/typography', () => ({
  LabelMedium: ({ children }) => <div>{children}</div>,
  ParagraphSmall: ({ children }) => <div>{children}</div>,
}));
jest.mock('baseui/avatar', () => ({ Avatar: () => null }));
jest.mock('baseui/toast', () => ({ toaster: { positive: jest.fn(), negative: jest.fn() } }));
jest.mock('../../profile/UserProfile', () => () => null);

describe('SideNav responsive', () => {
  let viewport;
  beforeEach(async () => {
    jest.clearAllMocks();
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });
  afterEach(() => viewport.remove());

  it('hides navigation behind a hamburger on mobile and closes it after selecting', () => {
    viewport = installViewport(375);
    render(<SideNav />);
    expect(screen.queryByText('View Purchases')).not.toBeInTheDocument();

    const button = screen.getByLabelText('Open menu');
    expect(button.style.minHeight).toBe('44px');
    fireEvent.click(button);
    expect(screen.getByText('View Purchases')).toBeInTheDocument();
    expect(screen.getByLabelText('Close menu')).toBeInTheDocument();

    fireEvent.click(screen.getByText('View Purchases'));
    expect(mockNavigate).toHaveBeenCalledWith('/view');
    expect(screen.queryByText('View Purchases')).not.toBeInTheDocument();
  });

  it('closes the drawer with the button on tablet', () => {
    viewport = installViewport(800);
    render(<SideNav />);
    fireEvent.click(screen.getByLabelText('Open menu'));
    expect(screen.getByText('Inventory')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Close menu'));
    expect(screen.queryByText('Inventory')).not.toBeInTheDocument();
  });

  it('renders the side column without a hamburger on desktop', () => {
    viewport = installViewport(1280);
    render(<SideNav />);
    expect(screen.getByText('View Purchases')).toBeInTheDocument();
    expect(screen.queryByLabelText('Open menu')).not.toBeInTheDocument();
  });

  it('switches layout when the window is resized', () => {
    viewport = installViewport(1280);
    render(<SideNav />);
    act(() => viewport.setWidth(500));
    expect(screen.getByLabelText('Open menu')).toBeInTheDocument();
  });

  it('shows Polish labels with pl', async () => {
    viewport = installViewport(1280);
    await act(async () => {
      await i18n.changeLanguage('pl');
    });
    render(<SideNav />);
    expect(screen.getByText('Dodaj zakupy')).toBeInTheDocument();
    expect(screen.getByText('Panel rodziny')).toBeInTheDocument();
    expect(screen.getByText('W rodzinie')).toBeInTheDocument();
  });

  it('shows the Polish menu label on mobile', async () => {
    viewport = installViewport(375);
    await act(async () => {
      await i18n.changeLanguage('pl');
    });
    render(<SideNav />);
    expect(screen.getByLabelText('Otwórz menu')).toBeInTheDocument();
  });
});
