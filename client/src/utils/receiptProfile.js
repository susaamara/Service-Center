/**
 * Receipt layout is driven by printer profile + paper size.
 * Thermal: narrow 80mm ticket. Document: A4/Letter-style layout for office inkjet/laser or PDF.
 */

export function normalizeReceiptPrinter(value) {
  const v = String(value || '').trim();
  if (v === 'Default Printer') return 'Default';
  return v;
}

export function isThermalReceiptLayout(settings = {}) {
  const pr = normalizeReceiptPrinter(settings.receiptPrinter);
  const paper = settings.receiptPaperSize || 'Thermal';

  if (pr === 'PDF') return false;
  if (paper === 'A4' || paper === 'Letter') return false;
  if (pr === 'Xprinter365B' || pr === 'POS80mm' || pr === 'Thermal') return true;
  if (paper === 'Thermal') return true;
  return false;
}

export function getReceiptPaperWidth(settings = {}) {
  if (isThermalReceiptLayout(settings)) return '80mm';
  const paper = settings.receiptPaperSize;
  if (paper === 'A4') return '210mm';
  if (paper === 'Letter') return '215.9mm';
  return '210mm';
}

export function getReceiptPrintPageSize(settings = {}) {
  if (isThermalReceiptLayout(settings)) return '80mm auto';
  switch (settings.receiptPaperSize) {
    case 'A4':
      return 'A4';
    case 'Letter':
      return 'letter';
    default:
      return 'A4';
  }
}
