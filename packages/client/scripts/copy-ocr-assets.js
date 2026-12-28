// Copies the OCR engine's worker, WebAssembly core and Polish language data from node_modules into
// public/ocr, so the browser loads them from our own origin instead of a CDN. Runs before start and build.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const target = path.join(root, 'public', 'ocr');
const modules = path.join(root, 'node_modules');

// only the LSTM cores: the app asks for the LSTM engine, and the browser picks the SIMD one when it can
const files = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['@tesseract.js-data/pol/4.0.0_best_int/pol.traineddata.gz', 'lang/pol.traineddata.gz'],
];

fs.rmSync(target, { recursive: true, force: true });
files.forEach(([from, to]) => {
  const source = path.join(modules, from);
  if (!fs.existsSync(source)) {
    console.error(`copy-ocr-assets: ${from} is missing, run yarn install`);
    process.exit(1);
  }
  const destination = path.join(target, to);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
});
console.log(`copy-ocr-assets: ${files.length} files copied to public/ocr`);
