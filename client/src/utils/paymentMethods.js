/**
 * Shared payment methods - same source as Product Management > Payment Methods.
 * Used by Sales (POS), PaymentMethodModal, PaymentMethodManagement, and receipt.
 */
export const PAYMENT_METHODS_STORAGE_KEY = 'pos-payment-methods';
const DEFAULTS = [
  { id: 'cash', name: 'Cash', code: 'cash' },
  { id: 'card', name: 'Card', code: 'card' },
  { id: 'digital', name: 'Digital', code: 'digital' },
  { id: 'cheque', name: 'Cheque', code: 'cheque' },
  { id: 'credit', name: 'Credit', code: 'credit' },
  { id: 'debit', name: 'Debit', code: 'debit' }
];

export function getPaymentMethods() {
  try {
    const s = localStorage.getItem(PAYMENT_METHODS_STORAGE_KEY);
    if (s) {
      const parsed = JSON.parse(s);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULTS;
    }
  } catch (e) {}
  return [...DEFAULTS];
}

export function getDefaultPaymentMethodCode() {
  const methods = getPaymentMethods();
  return (methods[0] && methods[0].code) || 'cash';
}

/**
 * Credit / cheque (and debit) → pending until completed. Uses only the payment method code
 * sent at checkout (not labels/templates). Matches exact codes and codes containing
 * "credit" or "cheque" (e.g. store_credit).
 */
export function isDeferredPaymentMethod(paymentMethod) {
  const c = String(paymentMethod || '').toLowerCase().trim();
  if (!c) return false;
  if (c === 'credit' || c === 'cheque' || c === 'debit' || c === 'check') return true;
  if (c.includes('credit') || c.includes('cheque')) return true;
  return false;
}

