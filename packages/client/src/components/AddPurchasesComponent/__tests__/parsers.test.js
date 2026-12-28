import { recognizeText } from '../../../utils/ocr';
import { biedronkaParser, lidlParser, auchanParser, csvParser } from '../utils';
import {
  BIEDRONKA_RECEIPT,
  LIDL_RECEIPT,
  AUCHAN_RECEIPT,
  NOT_A_RECEIPT,
  BIEDRONKA_BROKEN,
  AUCHAN_BROKEN,
} from '../test-fixtures/receipts';
import { CSV_SAMPLE, CSV_WITH_JUNK_LINES } from '../test-fixtures/purchases.csv';

jest.mock('../../../utils/ocr', () => ({ recognizeText: jest.fn() }));

const row = (fields) => ({ category: '', discount: 0, ...fields });
const readReceipt = (text) => recognizeText.mockResolvedValue(text);
const file = new Blob(['image bytes']);

describe('receipt parsers', () => {
  beforeEach(() => recognizeText.mockReset());

  describe('Biedronka', () => {
    it('turns a receipt into purchase rows, applying the discount line to the item above it', async () => {
      readReceipt(BIEDRONKA_RECEIPT);

      expect(await biedronkaParser(file)).toEqual([
        row({ name: 'Mleko UHT 3,2% 1L', quantity: 2, unit: 'pcs', price: 7.98, date: '2024-03-12', note: 'Biedronka' }),
        row({ name: 'Chleb pszenny 500g', quantity: 1, unit: 'pcs', price: 3.49, discount: 22, date: '2024-03-12', note: 'Biedronka' }),
        row({ name: 'Pomidory kg', quantity: 0.74, unit: 'kg', price: 7.39, date: '2024-03-12', note: 'Biedronka' }),
        row({ name: 'Banany luz', quantity: 0.5, unit: 'g', price: 3, date: '2024-03-12', note: 'Biedronka' }),
      ]);
      expect(recognizeText).toHaveBeenCalledWith(file);
    });

    it('returns no rows for text that is not a receipt', async () => {
      readReceipt(NOT_A_RECEIPT);
      expect(await biedronkaParser(file)).toEqual([]);
    });

    it('does not throw on a discount with no item above it', async () => {
      readReceipt(BIEDRONKA_BROKEN);
      expect(await biedronkaParser(file)).toEqual([]);
    });

    it('passes an OCR failure on to the caller', async () => {
      recognizeText.mockRejectedValue(new Error('engine failed'));
      await expect(biedronkaParser(file)).rejects.toThrow('engine failed');
    });
  });

  describe('Lidl', () => {
    it('turns a receipt into purchase rows, joining name lines with price lines and applying the coupon', async () => {
      readReceipt(LIDL_RECEIPT);

      expect(await lidlParser(file)).toEqual([
        row({ name: 'Mleko UHT 3,2%', quantity: 2, unit: 'pcs', price: 7.98, date: '2024-03-12', note: 'Lidl' }),
        row({ name: 'Chleb pszenny', quantity: 1, unit: 'pcs', price: 3.49, discount: 22, date: '2024-03-12', note: 'Lidl' }),
        row({ name: 'Banany luz', quantity: 1.474, unit: 'g', price: 8.83, date: '2024-03-12', note: 'Lidl' }),
      ]);
    });

    it('returns an empty list when the receipt has no date', async () => {
      readReceipt(NOT_A_RECEIPT);
      expect(await lidlParser(file)).toEqual([]);
    });

    it('returns an empty list for a dated receipt with no item lines', async () => {
      readReceipt('LIDL\n2024-03-12\nSuma PTU A 0.00');
      expect(await lidlParser(file)).toEqual([]);
    });
  });

  describe('Auchan', () => {
    it('turns a receipt into purchase rows, applying the discount line to the item named in it', async () => {
      readReceipt(AUCHAN_RECEIPT);

      expect(await auchanParser(file)).toEqual([
        row({ name: 'SER GOUDA', quantity: 2, unit: 'pcs', price: 3.48, discount: 13, date: '2024-03-12', note: 'Auchan' }),
        row({ name: 'POMIDORY', quantity: 0.52, unit: 'kg', price: 5.19, date: '2024-03-12', note: 'Auchan' }),
      ]);
    });

    it('returns no rows for text that is not a receipt', async () => {
      readReceipt(NOT_A_RECEIPT);
      expect(await auchanParser(file)).toEqual([]);
    });

    it('does not throw on a discount for an unknown item, and keeps the whole name of a line without a code', async () => {
      readReceipt(AUCHAN_BROKEN);
      expect(await auchanParser(file)).toEqual([
        row({ name: 'SOMETHING WITHOUT A CODE', quantity: 2, unit: 'pcs', price: 3.98, date: '2024-03-12', note: 'Auchan' }),
      ]);
    });
  });
});

describe('CSV importer', () => {
  it('turns the rows below the header into purchases, reading quoted values and decimal commas', () => {
    expect(csvParser(CSV_SAMPLE)).toEqual([
      { name: 'Mleko', quantity: 2, unit: 'L', price: 7.98, category: 'Dairy', discount: 0, date: '2024-03-12', note: 'weekly' },
      { name: 'Chleb, razowy', quantity: 1, unit: 'pcs', price: 4.49, category: 'Bakery', discount: 10, date: '2024-03-13', note: '' },
    ]);
  });

  it('returns no rows for an empty file or a header only', () => {
    expect(csvParser('')).toEqual([]);
    expect(csvParser('name,quantity,unit,price,category,discount,date,note')).toEqual([]);
  });

  it('skips lines that are not purchases and falls back to today for an unreadable date', () => {
    const today = new Date().toISOString().split('T')[0];

    const rows = csvParser(CSV_WITH_JUNK_LINES);

    expect(rows.map((purchase) => purchase.name)).toEqual(['Mleko', 'Ser', 'Jajka']);
    expect(rows[1].date).toBe(today);
  });
});
