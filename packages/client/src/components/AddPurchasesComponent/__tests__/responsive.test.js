import React from 'react';
import { act, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing';

import renderWithI18n from '../../../test-utils/render-with-i18n';
import { installViewport } from '../../../test-utils/mock-viewport';
import AddPurchasesComponent from '../index';

jest.mock('../../form/category-select', () => () => <div />);
jest.mock('../../form/name-select', () => () => <div />);

const renderScreen = () =>
  renderWithI18n(
    <MockedProvider mocks={[]} addTypename={false}>
      <AddPurchasesComponent />
    </MockedProvider>
  );

describe('AddPurchasesComponent layout by breakpoint', () => {
  let viewport;
  afterEach(() => viewport.remove());

  it('stacks fields into a compact card form on mobile', async () => {
    viewport = installViewport(375);
    renderScreen();
    await act(async () => {});
    expect(screen.getByTestId('purchases-compact')).toBeInTheDocument();
    expect(screen.getAllByTestId('purchase-form-card')).toHaveLength(1);
    expect(screen.getByText('Quantity*')).toBeInTheDocument();
  });

  it('keeps the wide grid on desktop', async () => {
    viewport = installViewport(1280);
    renderScreen();
    await act(async () => {});
    expect(screen.queryByTestId('purchases-compact')).not.toBeInTheDocument();
  });
});
