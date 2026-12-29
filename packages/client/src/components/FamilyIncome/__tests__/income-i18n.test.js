import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';

import i18n from '../../../i18n';
import renderWithI18n from '../../../test-utils/render-with-i18n';
import DeleteIncomeDialog from '../DeleteIncomeDialog';
import IncomeForm from '../IncomeForm';
import FamilyIncomeFilters from '../FamilyIncomeFilters';

const plain = text => text.replace(/\u00a0/g, ' ');

const income = {
  id: 'inc-1',
  amount: 12345.5,
  date: new Date(2026, 11, 25, 12).toISOString(),
  currency: { code: 'PLN', symbol: 'zł' },
};

const initialValues = {
  date: new Date(2026, 11, 25, 12),
  amount: '100',
  currencyId: '507f1f77bcf86cd799439011',
  typeId: '507f1f77bcf86cd799439012',
  contributorId: '507f1f77bcf86cd799439013',
  periodicity: 'MONTHLY',
  note: '',
};

describe('income translation', () => {
  afterEach(async () => {
    await act(() => i18n.changeLanguage('en'));
  });

  it('shows the delete dialog in Polish with a Polish amount and date', async () => {
    renderWithI18n(
      <MockedProvider mocks={[]} addTypename={false}>
        <DeleteIncomeDialog income={income} isOpen onClose={() => {}} refetch={() => {}} />
      </MockedProvider>
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Usunąć dochód?')).toBeInTheDocument();
    expect(screen.getByText(/Czy na pewno chcesz usunąć/)).toBeInTheDocument();
    expect(screen.getByText('12 345,50 PLN', { normalizer: plain })).toBeInTheDocument();
    expect(screen.getByText(/data: 25\.12\.2026/)).toBeInTheDocument();
    expect(screen.getByText('Anuluj')).toBeInTheDocument();
    expect(screen.getByText('Usuń')).toBeInTheDocument();
  });

  it('translates the periodicity label but submits the enum value unchanged', async () => {
    const onSubmit = jest.fn();
    renderWithI18n(
      <MockedProvider mocks={[]} addTypename={false}>
        <IncomeForm initialValues={initialValues} onSubmit={onSubmit} />
      </MockedProvider>
    );
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Okresowość')).toBeInTheDocument();
    expect(screen.getByText('Co miesiąc')).toBeInTheDocument();
    expect(screen.getByText('Notatka (opcjonalnie)')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Zapisz'));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      periodicity: 'MONTHLY',
      amount: 100,
      currencyId: initialValues.currencyId,
      typeId: initialValues.typeId,
    }));
  });

  it('shows Polish validation messages in the form', async () => {
    renderWithI18n(
      <MockedProvider mocks={[]} addTypename={false}>
        <IncomeForm onSubmit={jest.fn()} />
      </MockedProvider>
    );
    await act(() => i18n.changeLanguage('pl'));

    fireEvent.click(screen.getByText('Zapisz'));

    expect(screen.getByText('Kwota musi być większa niż 0')).toBeInTheDocument();
    expect(screen.getByText('Typ dochodu jest wymagany')).toBeInTheDocument();
  });

  it('shows the filters in Polish', async () => {
    renderWithI18n(<FamilyIncomeFilters initialFilters={null} onFilterChange={() => {}} />);
    await act(() => i18n.changeLanguage('pl'));

    expect(screen.getByText('Zakres dat')).toBeInTheDocument();
    expect(screen.getByText('Zastosuj filtry')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Wybierz zakres dat')).toBeInTheDocument();
  });
});

// The server refuses a periodicity outside this list (packages/server/src/constants/familyIncomeEnums.js)
const SERVER_PERIODICITIES = ['ONE_TIME', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];

describe('income periodicity labels', () => {
  it.each(['en', 'pl'])('has a label for exactly the values the server accepts in %s', async language => {
    const labels = i18n.getResourceBundle(language, 'translation').income.periodicity;

    expect(Object.keys(labels).sort()).toEqual([...SERVER_PERIODICITIES].sort());
  });
});
