import { getEmptyPurchase } from '../constants';

describe('getEmptyPurchase', () => {
  it('includes applyToInventory default false', () => {
    expect(getEmptyPurchase().applyToInventory).toBe(false);
  });
});
