import en from '../locales/en.json';
import pl from '../locales/pl.json';

const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? flatten(value, `${prefix}${key}.`)
      : [`${prefix}${key}`]
  );

describe('locale resources', () => {
  it('en and pl contain the same keys', () => {
    expect(flatten(pl).sort()).toEqual(flatten(en).sort());
  });
});
