import React from 'react';
import { act, screen, fireEvent, waitFor } from '@testing-library/react';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import { MockedProvider } from '@apollo/client/testing';
import { toaster } from 'baseui/toast';
import i18n from '../../../i18n';
import TelegramLinkSection from '../TelegramLinkSection';
import {
  REQUEST_TELEGRAM_LINK_MUTATION,
  CANCEL_TELEGRAM_LINK_MUTATION,
  UNLINK_TELEGRAM_MUTATION,
} from '../../../gql/auth';

jest.mock('baseui/toast', () => ({
  ...jest.requireActual('baseui/toast'),
  toaster: { positive: jest.fn(), negative: jest.fn(), info: jest.fn() },
}));

const mockRefetchUser = jest.fn();
let mockUser;

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    refetchUser: mockRefetchUser,
  }),
}));

describe('TelegramLinkSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.open = jest.fn();
    mockUser = {
      id: 'user-1',
      telegram: { isLinked: false, username: null, linkedAt: null },
    };
  });

  it('renders connect action when telegram is not linked', () => {
    renderWithI18n(
      <MockedProvider mocks={[]} addTypename={false}>
        <TelegramLinkSection />
      </MockedProvider>
    );

    expect(screen.getByText('Telegram')).toBeInTheDocument();
    expect(screen.getByText('Connect Telegram')).toBeInTheDocument();
  });

  it('requests a link and opens Telegram', async () => {
    const mocks = [
      {
        request: { query: REQUEST_TELEGRAM_LINK_MUTATION },
        result: {
          data: {
            requestTelegramLink: {
              deepLink: 'https://t.me/expence_buddy_bot?start=abc',
              expiresAt: '2099-01-01T00:00:00.000Z',
            },
          },
        },
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <TelegramLinkSection />
      </MockedProvider>
    );

    fireEvent.click(screen.getByText('Connect Telegram'));

    await waitFor(() => {
      expect(window.open).toHaveBeenCalledWith(
        'https://t.me/expence_buddy_bot?start=abc',
        '_blank',
        'noopener,noreferrer'
      );
    });

    expect(screen.getByText('Open Telegram')).toBeInTheDocument();
    expect(screen.getByText('Cancel linking')).toBeInTheDocument();
  });

  it('cancels a pending link', async () => {
    const mocks = [
      {
        request: { query: REQUEST_TELEGRAM_LINK_MUTATION },
        result: {
          data: {
            requestTelegramLink: {
              deepLink: 'https://t.me/expence_buddy_bot?start=abc',
              expiresAt: '2099-01-01T00:00:00.000Z',
            },
          },
        },
      },
      {
        request: { query: CANCEL_TELEGRAM_LINK_MUTATION },
        result: { data: { cancelTelegramLink: true } },
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <TelegramLinkSection />
      </MockedProvider>
    );

    fireEvent.click(screen.getByText('Connect Telegram'));
    await screen.findByText('Cancel linking');
    fireEvent.click(screen.getByText('Cancel linking'));

    await waitFor(() => {
      expect(screen.getByText('Connect Telegram')).toBeInTheDocument();
    });
    expect(toaster.info).toHaveBeenCalledWith('Telegram linking cancelled');
  });

  it('shows connected username and unlinks after confirm', async () => {
    mockUser = {
      id: 'user-1',
      telegram: { isLinked: true, username: 'anna_k', linkedAt: '2026-08-20T00:00:00.000Z' },
    };

    const mocks = [
      {
        request: { query: UNLINK_TELEGRAM_MUTATION },
        result: {
          data: {
            unlinkTelegram: {
              id: 'user-1',
              telegram: { isLinked: false, username: null, linkedAt: null },
            },
          },
        },
      },
    ];

    renderWithI18n(
      <MockedProvider mocks={mocks} addTypename={false}>
        <TelegramLinkSection />
      </MockedProvider>
    );

    expect(screen.getByText('Connected as @anna_k')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Unlink Telegram'));
    fireEvent.click(screen.getByText('Unlink'));

    await waitFor(() => {
      expect(screen.getByText('Unlink Telegram')).toBeInTheDocument();
    });
    expect(toaster.positive).toHaveBeenCalledWith('Telegram unlinked');
  });

  it('shows Polish text with pl', async () => {
    mockUser = {
      id: 'user-1',
      telegram: { isLinked: true, username: 'anna_k', linkedAt: '2026-08-20T00:00:00.000Z' },
    };

    renderWithI18n(
      <MockedProvider mocks={[]} addTypename={false}>
        <TelegramLinkSection />
      </MockedProvider>
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Połączono jako @anna_k')).toBeInTheDocument();
    expect(screen.getByText('Odłącz Telegram')).toBeInTheDocument();
    await act(() => i18n.changeLanguage('en'));
  });
});
