import fs from 'fs';
import path from 'path';

import en from '../locales/en.json';
import pl from '../locales/pl.json';

const SRC = path.resolve(__dirname, '../..');
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const NAMESPACES = Object.keys(en);

const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? flatten(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, value]]
  );

const toMap = obj => new Map(flatten(obj));
// Languages have different plural forms (en: one/other, pl: one/few/many/other)
const baseOf = key => key.replace(PLURAL_SUFFIX, '');
const baseKeys = map => new Set([...map.keys()].map(baseOf));
const placeholders = value => [...String(value).matchAll(/{{\s*([\w.]+)\s*}}|<(\w+)>/g)].map(m => m[1] || `<${m[2]}>`);

// Placeholders per base key: the union over its plural forms
const placeholderMap = map => {
  const result = new Map();
  map.forEach((value, key) => {
    const base = baseOf(key);
    const set = result.get(base) || new Set();
    placeholders(value).forEach(p => set.add(p));
    result.set(base, set);
  });
  return result;
};

export const findKeyMismatches = (reference, other) => {
  const ref = baseKeys(toMap(reference));
  const oth = baseKeys(toMap(other));
  return {
    missing: [...ref].filter(k => !oth.has(k)),
    extra: [...oth].filter(k => !ref.has(k)),
  };
};

export const findEmptyValues = resource =>
  flatten(resource).filter(([, value]) => typeof value !== 'string' || value.trim() === '').map(([key]) => key);

export const findPlaceholderMismatches = (reference, other) => {
  const ref = placeholderMap(toMap(reference));
  const oth = placeholderMap(toMap(other));
  return [...ref.keys()].filter(key => {
    if (!oth.has(key)) {
      return false;
    }
    const a = [...ref.get(key)].filter(p => p !== 'count').sort().join(',');
    const b = [...oth.get(key)].filter(p => p !== 'count').sort().join(',');
    return a !== b;
  });
};

// A key is known when it, a plural form of it, or (for a dynamic key) anything under its prefix exists
export const isKnownKey = (resource, key) => {
  const map = toMap(resource);
  const bases = baseKeys(map);
  if (key.endsWith('.')) {
    return [...bases].some(k => k.startsWith(key));
  }
  return bases.has(key);
};

const SKIPPED_DIRS = new Set(['node_modules', '__tests__', 'test-utils', 'locales']);

const walk = dir =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return SKIPPED_DIRS.has(entry.name) ? [] : walk(full);
    }
    return /\.(js|jsx)$/.test(entry.name) && !/\.(test|spec)\.js$/.test(entry.name) ? [full] : [];
  });

const sourceFiles = walk(SRC);
const reactFiles = sourceFiles.filter(file => /from 'react'/.test(fs.readFileSync(file, 'utf8')));
const rel = file => path.relative(SRC, file).replace(/\\/g, '/');

// Keys used through t('...'), i18nKey="...", or constants such as titleKey: 'nav.x'
export const extractKeys = source => {
  const keys = new Set();
  const literal = new RegExp(`['"\`]((?:${NAMESPACES.join('|')})\\.[\\w.]*[\\w.${'$'}{}]*)['"\`]`, 'g');
  [...source.matchAll(literal)].forEach(([, raw]) => {
    if (raw.includes('${')) {
      keys.add(raw.slice(0, raw.indexOf('${')));
    } else {
      keys.add(raw);
    }
  });
  [...source.matchAll(/\bt\(\s*['"]([\w.]+)['"]/g)].forEach(([, key]) => keys.add(key));
  return [...keys];
};

// JSX text with letters that is not wrapped in an expression; ignores arrows, comparisons and generics
export const findJsxText = source => {
  const found = [];
  [...source.matchAll(/(?<![=-])>([^<>{}=;&`]*)(?=[<{])/g)].forEach(([, text]) => {
    const trimmed = text.replace(/\s+/g, ' ').trim();
    const isTernary = /[)]\s*[:?]|[:?]\s*[(]/.test(trimmed);
    if (/\p{L}{2,}/u.test(trimmed) && !isTernary && !/^[()[\]\s.,:;|/·•—–-]*$/.test(trimmed)) {
      found.push(trimmed);
    }
  });
  return found;
};

// Parsers match literal receipt wording, and icons are not user text
const JSX_TEXT_EXEMPT = [/^AddPurchasesComponent\/utils\//, /^icons\//, /^serviceWorker\.js$/, /^utils\/testErrorLink/, /^i18n\//];

describe('locale resources are complete', () => {
  it('en and pl have the same keys', () => {
    expect(findKeyMismatches(en, pl)).toEqual({ missing: [], extra: [] });
  });

  it('has no empty values', () => {
    expect(findEmptyValues(en)).toEqual([]);
    expect(findEmptyValues(pl)).toEqual([]);
  });

  it('uses the same interpolation placeholders in both languages', () => {
    expect(findPlaceholderMismatches(en, pl)).toEqual([]);
  });

  it('detects a key removed from pl.json', () => {
    const broken = JSON.parse(JSON.stringify(pl));
    delete broken.nav.inventory;
    expect(findKeyMismatches(en, broken).missing).toContain('nav.inventory');
  });

  it('detects an empty value and a changed placeholder', () => {
    const broken = JSON.parse(JSON.stringify(pl));
    broken.nav.inventory = ' ';
    broken.shoppingLists.overview.loadFailed = 'Błąd';
    expect(findEmptyValues(broken)).toContain('nav.inventory');
    expect(findPlaceholderMismatches(en, broken)).toContain('shoppingLists.overview.loadFailed');
  });
});

describe('translation keys used in source exist', () => {
  const used = sourceFiles.flatMap(file => extractKeys(fs.readFileSync(file, 'utf8')).map(key => ({ key, file: rel(file) })));

  it('finds the keys in the source', () => {
    expect(used.length).toBeGreaterThan(100);
  });

  it('has every key in en.json and pl.json', () => {
    const unknown = used.filter(({ key }) => !isKnownKey(en, key) || !isKnownKey(pl, key));
    expect(unknown).toEqual([]);
  });

  it('detects a t() key missing from en.json', () => {
    expect(extractKeys("t('nav.doesNotExist')")).toEqual(['nav.doesNotExist']);
    expect(isKnownKey(en, 'nav.doesNotExist')).toBe(false);
    expect(isKnownKey(en, 'nav.inventory')).toBe(true);
    expect(isKnownKey(en, 'shoppingLists.priorities.')).toBe(true);
  });
});

describe('no hard-coded user-visible text in JSX', () => {
  it('detects a literal in JSX text', () => {
    expect(findJsxText('<div>Hello world</div>')).toEqual(['Hello world']);
    expect(findJsxText('<div>{t("a.b")}</div>')).toEqual([]);
    expect(findJsxText('const f = a => { return 1; };')).toEqual([]);
  });

  it('leaves no literal text in the components and pages', () => {
    const offenders = reactFiles
      .filter(file => !JSX_TEXT_EXEMPT.some(re => re.test(rel(file))))
      .flatMap(file => findJsxText(fs.readFileSync(file, 'utf8')).map(text => `${rel(file)}: ${text}`));
    expect(offenders).toEqual([]);
  });

  it('leaves no literal text in label, placeholder, title and aria-label attributes', () => {
    const attribute = /(?:label|placeholder|title|caption|aria-label)="([^"{}]*\p{L}{2,}[^"{}]*)"/gu;
    const offenders = reactFiles
      .filter(file => !JSX_TEXT_EXEMPT.some(re => re.test(rel(file))))
      .flatMap(file => [...fs.readFileSync(file, 'utf8').matchAll(attribute)].map(m => `${rel(file)}: ${m[1]}`));
    expect(offenders).toEqual([]);
  });
});
