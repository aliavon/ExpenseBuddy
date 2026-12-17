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
  const logs = [];
  const log = (...args) => {
    logs.push(args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  };

  log('start', { fileName: file?.name, fileType: file?.type, fileSize: file?.size });

  const worker = await Tesseract.createWorker(Tesseract.languages.POL);
  await worker.setParameters({ preserve_interword_spaces: '1' });
  const { data: { text } } = await worker.recognize(file);
  await worker.terminate();

  log('OCR text length:', text?.length);
  log(`OCR full text:\n${text}`);

  let [date] = new Date().toISOString()
    .split('T');
  const match = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  log('date match:', match);

  if (!match) {
    log('WARN: NO DATE FOUND');
    console.log(`[lidl-parser] FULL LOG\n${logs.join('\n')}`);
    return [];
  }

  const [
    fullMatch,
    year,
    month,
    day,
  ] = match;
  date = `${year}-${month}-${day}`;
  log('parsed date:', date);

  const headerIdx = text.indexOf(fullMatch);
  const croppedFromHeader = text.slice(headerIdx);
  const footerIdx = croppedFromHeader.indexOf('PTU');
  const croppedText = footerIdx === -1
    ? croppedFromHeader
    : croppedFromHeader.slice(0, footerIdx);
  log(`cropped text:\n${croppedText}`);

  const lines = croppedText
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    // skip date header line
    .filter((line, i) => !(i === 0 && line === fullMatch));

  log('lines count:', lines.length);

  const parsedData = [];
  let pendingName = '';

  const applyDiscount = (rawAmount, lineIndex) => {
    if (parsedData.length === 0) {
      log(`WARN: line[${lineIndex}] discount skipped — no previous item`);
      return;
    }
    const prev = parsedData.at(-1);
    const discountPrice = Math.abs(parseFloat(rawAmount.replace(',', '.')));
    const discountPct = parseFloat((discountPrice * 100 / prev.price).toFixed(0));
    prev.price = parseFloat((prev.price - discountPrice).toFixed(2));
    prev.discount = parseFloat((prev.discount + discountPct).toFixed(0));
    log(`line[${lineIndex}] discount applied`, {
      discountPrice,
      discountPct,
      newPrice: prev.price,
    });
  };

  const pushItem = (name, quantityStr, priceStr, lineIndex) => {
    let unit = 'pcs';
    if (name.includes('Luz') || name.includes('luz')) {
      unit = 'g';
    }
    const item = {
      name: name.trim(),
      quantity: parseFloat(quantityStr.replace(',', '.')),
      unit,
      price: parseFloat(priceStr.replace(',', '.')),
      category: '',
      discount: 0,
      date,
      note: 'Lidl',
    };
    log(`line[${lineIndex}] PUSH item`, item);
    parsedData.push(item);
  };

  lines.forEach((line, index) => {
    const parts = line.split(/ {2,}/).filter(Boolean);
    const [nameCandidate] = parts;
    const [lastPart] = parts.slice(-1);

    // Discount line: "Lidl Plus kupon             -9,00"
    const isDiscountName = DISCOUNT_NAMES.includes(nameCandidate);
    const isNegativeAmount = parts.length >= 2
      && !ITEM_PRICE_RE.test(lastPart)
      && parseFloat(lastPart.replace(',', '.')) < 0;

    if (isDiscountName || isNegativeAmount) {
      log(`line[${index}] DISCOUNT`, { nameCandidate, lastPart });
      applyDiscount(lastPart, index);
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
        log(`WARN: line[${index}] price without name`, line);
        return;
      }

      pushItem(name, quantity, price, index);
      pendingName = '';
      return;
    }

    // Name-only line (new receipt style)
    pendingName = pendingName ? `${pendingName} ${line}` : line;
    log(`line[${index}] pending name:`, pendingName);
  });

  log('done, parsed items:', parsedData.length, parsedData);
  console.log(`[lidl-parser] FULL LOG\n${logs.join('\n')}`);
  return parsedData;
};

export default lidlParse;
