/* global Tesseract */

const DISCOUNT_NAMES = [
  'Lidl Plus rabat',
  'Lidl Plus voucher',
  'Lidl Plus kupon',
  'Rabat grupowy',
];

// "1 * 7.99 7.99 C" or "1,474kg x 3.99 5.88 C"
const ITEM_PRICE_RE = /([0-9]{1,2}(?:[,.][0-9]{1,3})?k?g?)\s*[x*]\s*([0-9]{1,3}[,.][0-9]{1,2})\s+([0-9]{1,3}[,.][0-9]{1,2})/;

const lidlParse = async file => {
  const worker = await Tesseract.createWorker(Tesseract.languages.POL);
  await worker.setParameters({ preserve_interword_spaces: '1' });
  const { data: { text } } = await worker.recognize(file);
  await worker.terminate();

  let [date] = new Date().toISOString()
    .split('T');
  const match = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);

  if (!match) {
    return [];
  }

  const [
    fullMatch,
    year,
    month,
    day,
  ] = match;
  date = `${year}-${month}-${day}`;

  const headerIdx = text.indexOf(fullMatch);
  const croppedFromHeader = text.slice(headerIdx);
  const footerIdx = croppedFromHeader.indexOf('PTU');
  const croppedText = footerIdx === -1
    ? croppedFromHeader
    : croppedFromHeader.slice(0, footerIdx);

  const lines = croppedText
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    // skip date header line
    .filter((line, i) => !(i === 0 && line === fullMatch));

  const parsedData = [];
  let pendingName = '';

  const applyDiscount = rawAmount => {
    if (parsedData.length === 0) {
      return;
    }
    const prev = parsedData.at(-1);
    const discountPrice = Math.abs(parseFloat(rawAmount.replace(',', '.')));
    const discountPct = parseFloat((discountPrice * 100 / prev.price).toFixed(0));
    prev.price = parseFloat((prev.price - discountPrice).toFixed(2));
    prev.discount = parseFloat((prev.discount + discountPct).toFixed(0));
  };

  const pushItem = (name, quantityStr, priceStr) => {
    let unit = 'pcs';
    if (name.includes('Luz') || name.includes('luz')) {
      unit = 'g';
    }
    parsedData.push({
      name: name.trim(),
      quantity: parseFloat(quantityStr.replace(',', '.')),
      unit,
      price: parseFloat(priceStr.replace(',', '.')),
      category: '',
      discount: 0,
      date,
      note: 'Lidl',
    });
  };

  lines.forEach(line => {
    const parts = line.split(/ {2,}/).filter(Boolean);
    const [nameCandidate] = parts;
    const [lastPart] = parts.slice(-1);

    // Discount line: "Lidl Plus kupon             -9,00"
    const isDiscountName = DISCOUNT_NAMES.includes(nameCandidate);
    const isNegativeAmount = parts.length >= 2
      && !ITEM_PRICE_RE.test(lastPart)
      && parseFloat(lastPart.replace(',', '.')) < 0;

    if (isDiscountName || isNegativeAmount) {
      applyDiscount(lastPart);
      pendingName = '';
      return;
    }

    // Price somewhere on the line (own line, or leftover name + price)
    const pricePart = parts.find(part => ITEM_PRICE_RE.test(part)) || (
      ITEM_PRICE_RE.test(line) ? line : null
    );

    if (pricePart) {
      const itemMatch = pricePart.match(ITEM_PRICE_RE);
      const [, quantity, , price] = itemMatch;
      const nameFromLine = parts
        .filter(part => part !== pricePart)
        .join(' ')
        .trim();
      const name = [pendingName, nameFromLine]
        .filter(Boolean)
        .join(' ')
        .trim();

      if (!name) {
        return;
      }

      pushItem(name, quantity, price);
      pendingName = '';
      return;
    }

    // Name-only line (new receipt style)
    pendingName = pendingName ? `${pendingName} ${line}` : line;
  });

  return parsedData;
};

export default lidlParse;
