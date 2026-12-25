import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MockedProvider } from '@apollo/client/testing';

import i18n from '../../../i18n';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import { MY_JOIN_REQUESTS_QUERY } from '../../../gql/family';
import FamilySetupPage from '../FamilySetupPage';
import FamilyInfoCard from '../../../components/family/FamilyInfoCard';
import FamilyMembersList from '../../../components/family/FamilyMembersList';
import JoinRequestsSection from '../../../components/family/JoinRequestsSection';
import RemoveMemberModal from '../../../components/family/RemoveMemberModal';

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { firstName: 'Anna' }, refetchUser: jest.fn() }),
}));

const joinRequestsMock = {
  request: { query: MY_JOIN_REQUESTS_QUERY },
  result: {
    data: {
      myJoinRequests: [
        {
          id: 'r1',
          family: { id: 'f1', name: 'Kowalscy', description: null },
          owner: { id: 'o1', firstName: 'Jan', lastName: 'Kowalski', email: 'jan@example.com' },
          status: 'PENDING',
          message: null,
          requestedAt: new Date(2026, 11, 25, 12).toISOString(),
          respondedAt: null,
          responseMessage: null,
          isActive: true,
        },
      ],
    },
  },
};

const noop = () => {};

describe('family translation', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('shows the setup page in Polish with Polish dates', async () => {
    renderWithI18n(
      <MockedProvider mocks={[joinRequestsMock]} addTypename={false}>
        <MemoryRouter>
          <FamilySetupPage />
        </MemoryRouter>
      </MockedProvider>
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Konfiguracja rodziny')).toBeInTheDocument();
    expect(screen.getByText(/Witaj Anna!/)).toBeInTheDocument();
    expect(screen.getByText('Utwórz nową rodzinę')).toBeInTheDocument();
    expect(await screen.findByText('Wysłano: 25.12.2026')).toBeInTheDocument();
    expect(screen.getByText('⏳ Oczekuje')).toBeInTheDocument();
    expect(screen.getByText('Brak opisu')).toBeInTheDocument();
  });

  it('shows the setup page in English with English dates', async () => {
    renderWithI18n(
      <MockedProvider mocks={[joinRequestsMock]} addTypename={false}>
        <MemoryRouter>
          <FamilySetupPage />
        </MemoryRouter>
      </MockedProvider>
    );

    expect(screen.getByText('Family Setup')).toBeInTheDocument();
    expect(await screen.findByText('Requested: 12/25/2026')).toBeInTheDocument();
  });

  it('shows the family info card in Polish with plural members', async () => {
    const user = { family: { name: 'Kowalscy', description: 'Opis', createdAt: '2026-12-25T12:00:00' } };
    const members = [{ id: '1' }, { id: '2' }, { id: '5' }];
    renderWithI18n(<FamilyInfoCard user={user} members={members} isOwner onEditClick={noop} />);
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('3 członków')).toBeInTheDocument();
    expect(screen.getByText('25.12.2026')).toBeInTheDocument();
    expect(screen.getByText('Edytuj dane rodziny')).toBeInTheDocument();
  });

  it('shows member roles in Polish', async () => {
    const members = [
      { id: '1', firstName: 'Jan', lastName: 'K', email: 'j@x.pl', roleInFamily: 'OWNER', createdAt: '2026-12-25T12:00:00' },
      { id: '2', firstName: 'Ola', lastName: 'K', email: 'o@x.pl', roleInFamily: 'MEMBER', createdAt: '2026-12-25T12:00:00' },
    ];
    renderWithI18n(<FamilyMembersList members={members} isOwner onRemoveMember={noop} />);
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Członkowie rodziny (2)')).toBeInTheDocument();
    expect(screen.getByText('WŁAŚCICIEL')).toBeInTheDocument();
    expect(screen.getByText('j@x.pl • WŁAŚCICIEL • Dołączył(a): 25.12.2026')).toBeInTheDocument();
    expect(screen.getByText('Usuń')).toBeInTheDocument();
  });

  it('sends APPROVED and REJECTED unchanged in Polish', async () => {
    const onHandleRequest = jest.fn();
    const requests = [
      { id: 'r1', user: { firstName: 'A', lastName: 'B', email: 'a@x.pl' }, requestedAt: '2026-12-25T12:00:00' },
    ];
    renderWithI18n(
      <JoinRequestsSection
        requests={requests}
        responseMessages={{}}
        onResponseMessageChange={noop}
        onHandleRequest={onHandleRequest}
      />
    );
    await act(() => i18n.changeLanguage('pl'));

    fireEvent.click(screen.getByText('Zatwierdź'));
    fireEvent.click(screen.getByText('Odrzuć'));

    expect(onHandleRequest).toHaveBeenNthCalledWith(1, 'r1', 'APPROVED');
    expect(onHandleRequest).toHaveBeenNthCalledWith(2, 'r1', 'REJECTED');
  });

  it('shows the removal confirmation in Polish with the member name in bold', async () => {
    renderWithI18n(
      <RemoveMemberModal
        isOpen
        onClose={noop}
        memberToRemove={{ firstName: 'Ola', lastName: 'Nowak' }}
        onConfirm={noop}
      />
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Potwierdź usunięcie członka')).toBeInTheDocument();
    expect(screen.getByText('Ola Nowak').tagName).toBe('STRONG');
    expect(screen.getByText('Usuń członka')).toBeInTheDocument();
  });
});
