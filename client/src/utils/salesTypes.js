export const SALES_TYPES_STORAGE_KEY = 'pos-sales-types';

const DEFAULT_SALES_TYPES = [
  { id: 'st_sales', name: 'sales', code: 'sales' },
  { id: 'st_quotations', name: 'quotations', code: 'quotations' },
];

export function getSalesTypes() {
  try {
    const raw = localStorage.getItem(SALES_TYPES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // ignore
  }
  return DEFAULT_SALES_TYPES;
}

