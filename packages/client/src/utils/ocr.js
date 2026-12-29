// The engine, its worker and the language data are served from /ocr (see scripts/copy-ocr-assets.js).
// The library itself is imported on first use, so it stays out of the initial bundle.
const ocrUrl = path => new URL(`${process.env.PUBLIC_URL || ''}/ocr/${path}`, window.location.origin).href;

export const recognizeText = async file => {
  const { createWorker } = await import('tesseract.js');
  let worker;
  try {
    worker = await createWorker('pol', 1, {
      workerPath: ocrUrl('worker.min.js'),
      corePath: ocrUrl(''),
      langPath: ocrUrl('lang'),
    });
    await worker.setParameters({ preserve_interword_spaces: '1' });
    const { data: { text } } = await worker.recognize(file);
    return text;
  } catch (error) {
    // the engine can reject with a bare string or nothing at all, which hides the cause
    throw error instanceof Error ? error : new Error(`Text recognition failed: ${error ?? 'unknown error'}`);
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }
};
