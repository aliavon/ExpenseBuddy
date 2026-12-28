// Text as the OCR engine returns it for each shop's receipt. The Polish wording (headers, footers,
// discount labels) is what the parsers match literally.
export const BIEDRONKA_RECEIPT = [
  'BIEDRONKA SKLEP 1234',
  'Data 12.03.2024',
  '',
  'Nazwa  PTU  Ilość  Cena  Wartość',
  'Mleko UHT 3,2% 1L  A  2,000  3,99  7,98',
  'Chleb pszenny 500g  B  1,000  4,49  4,49',
  'Rabat  -1,00',
  'Pomidory kg  C  0,740  9,99  7,39',
  'Banany luz  C  0,500  5,99  3,00',
  'Sprzedaż opodatkowana A 19,87',
].join('\n');

export const LIDL_RECEIPT = [
  'LIDL Sp. z o.o.',
  '2024-03-12',
  'Mleko UHT 3,2%',
  '2 * 3.99 7.98 C',
  'Chleb pszenny',
  '1 * 4.49 4.49 C',
  'Lidl Plus kupon             -1,00',
  'Banany luz',
  '1,474kg x 5.99 8.83 C',
  'Suma PTU A 21.30',
].join('\n');

export const AUCHAN_RECEIPT = [
  'AUCHAN POLSKA',
  '2024-03-12',
  'SER GOUDA 1234A  2 x1,99 3,98A',
  'Rabat SER GOUDA 1234A  -0,50A',
  'POMIDORY 5678B  0,520 x9,99 5,19B',
  'SPRZEDAŻ OPODATK. A 8,67',
].join('\n');

export const NOT_A_RECEIPT = 'a photo of a cat\nnothing readable here\n';

// a discount line with no item above it, and a line the item pattern does not fit
export const BIEDRONKA_BROKEN = [
  'Data 12.03.2024',
  'Nazwa  PTU  Ilość  Cena  Wartość',
  'Rabat  -1,00',
  'Sprzedaż opodatkowana A 0,00',
].join('\n');

export const AUCHAN_BROKEN = [
  '2024-03-12',
  'Rabat SER GOUDA 1234A  -0,50A',
  'SOMETHING WITHOUT A CODE  2 x1,99 3,98A',
  'SPRZEDAŻ OPODATK. A 0,00',
].join('\n');
