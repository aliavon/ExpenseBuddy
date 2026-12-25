import en from '../locales/en.json';
import pl from '../locales/pl.json';

const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? flatten(value, `${prefix}${key}.`)
      : [`${prefix}${key}`]
  );

// Languages have different plural forms (en: one/other, pl: one/few/many/other)
const baseKeys = obj => [...new Set(flatten(obj).map(key => key.replace(/_(zero|one|two|few|many|other)$/, '')))].sort();

describe('locale resources', () => {
  it('en and pl contain the same keys', () => {
    expect(baseKeys(pl)).toEqual(baseKeys(en));
  });
});
