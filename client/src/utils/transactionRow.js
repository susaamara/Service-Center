/**
 * Stable DB id for completing pending SALE / DUMMY rows (API expects positive integers).
 * Reference like TXN-1776480843328 or DUMMY-… is display-only; completion uses numeric id.
 */
function coercePositiveInt(value) {
  if (value === '' || value == null) return null;
  if (typeof value === 'number' && Number.isFinite(value) && value >= 1) return Math.floor(value);
  const n = parseInt(String(value).trim(), 10);
  return Number.isFinite(n) && n >= 1 ? n : null;
}

export function getTransactionCompleteId(tx) {
  if (tx == null) return null;
  const candidates = [tx.id, tx.saleId, tx.dummyId];
  const orig = tx.originalObject;
  if (orig && typeof orig === 'object') {
    candidates.push(orig.id, orig.saleId);
  }
  for (const raw of candidates) {
    const n = coercePositiveInt(raw);
    if (n != null) return n;
  }
  return null;
}

export function normalizeTxStatus(tx) {
  return String(tx?.status ?? '').trim().toLowerCase();
}

function normalizeTxType(tx) {
  return String(tx?.type ?? '').trim().toUpperCase();
}

/** Pending inventory sale or manual (dummy) sale — eligible for complete + bulk select */
export function isPendingSaleOrDummyComplete(tx) {
  if (!tx) return false;
  if (normalizeTxStatus(tx) !== 'pending') return false;
  const ty = normalizeTxType(tx);
  return ty === 'SALE' || ty === 'DUMMY';
}
