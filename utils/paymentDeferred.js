/**
 * Deferred settlement: credit / cheque (and debit) sales stay pending until completed in the UI.
 * Based only on payment method string — not on client-supplied status or payment-method templates.
 */

function isDeferredPaymentMethod(paymentMethod) {
  const c = String(paymentMethod || '').toLowerCase().trim();
  if (!c) return false;
  if (c === 'credit' || c === 'cheque' || c === 'debit' || c === 'check') return true;
  if (c.includes('credit') || c.includes('cheque')) return true;
  return false;
}

module.exports = { isDeferredPaymentMethod };
