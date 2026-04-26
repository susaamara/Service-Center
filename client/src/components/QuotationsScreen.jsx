import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { get, post, put, patch, del } from '../utils/api';
import { formatCurrency } from '../utils/currency';
import { useSettings } from '../context/SettingsContext';

const emptyLine = () => ({
  productId: null,
  productName: '',
  quantity: 1,
  unitPrice: 0,
  discountAmount: 0,
  description: '',
  _search: ''
});

const STATUSES = ['draft', 'sent', 'accepted', 'declined', 'expired', 'converted'];

function computeSubtotal(lines) {
  return (lines || []).reduce((sum, L) => {
    const q = Math.max(1, parseInt(L.quantity, 10) || 1);
    const p = Math.max(0, parseFloat(L.unitPrice) || 0);
    const d = Math.max(0, parseFloat(L.discountAmount) || 0);
    return sum + Math.max(0, q * p - d);
  }, 0);
}

export default function QuotationsScreen() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const currency = settings?.currency || 'LKR';

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [searchIdx, setSearchIdx] = useState(null);
  const [productHits, setProductHits] = useState([]);

  const [form, setForm] = useState({
    customerId: '',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    customerAddress: '',
    validUntil: '',
    notes: '',
    discountAmount: 0,
    taxAmount: 0,
    status: 'draft',
    items: [emptyLine()]
  });

  const loadList = useCallback(async () => {
    setLoading(true);
    const res = await get('/quotations?limit=100');
    if (res.success && Array.isArray(res.data)) {
      setList(res.data);
    } else {
      setList([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadList();
    (async () => {
      const res = await get('/customers');
      if (res.success && Array.isArray(res.data)) setCustomers(res.data);
    })();
  }, [loadList]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      customerId: '',
      customerName: '',
      customerPhone: '',
      customerEmail: '',
      customerAddress: '',
      validUntil: '',
      notes: '',
      discountAmount: 0,
      taxAmount: 0,
      status: 'draft',
      items: [emptyLine()]
    });
    setEditorOpen(true);
  };

  const openEdit = async (row) => {
    const res = await get(`/quotations/${row.id}`);
    if (!res.success || !res.data) return;
    const q = res.data;
    setEditingId(q.id);
    setForm({
      customerId: q.customerId ? String(q.customerId) : '',
      customerName: q.customerName || '',
      customerPhone: q.customerPhone || '',
      customerEmail: q.customerEmail || '',
      customerAddress: q.customerAddress || '',
      validUntil: q.validUntil || '',
      notes: q.notes || '',
      discountAmount: parseFloat(q.discountAmount) || 0,
      taxAmount: parseFloat(q.taxAmount) || 0,
      status: q.status || 'draft',
      items: (q.items || []).length
        ? q.items.map((it) => ({
            productId: it.productId,
            productName: it.productName || '',
            quantity: it.quantity,
            unitPrice: parseFloat(it.unitPrice) || 0,
            discountAmount: parseFloat(it.discountAmount) || 0,
            description: it.description || '',
            _search: ''
          }))
        : [emptyLine()]
    });
    setEditorOpen(true);
  };

  const subtotalPreview = useMemo(() => computeSubtotal(form.items), [form.items]);
  const netPreview = useMemo(() => {
    const d = Math.max(0, parseFloat(form.discountAmount) || 0);
    const tx = Math.max(0, parseFloat(form.taxAmount) || 0);
    return Math.max(0, subtotalPreview - d + tx);
  }, [subtotalPreview, form.discountAmount, form.taxAmount]);

  const setLine = (idx, fields) => {
    setForm((f) => {
      const items = f.items.map((row, i) => (i === idx ? { ...row, ...fields } : row));
      return { ...f, items };
    });
  };

  const addLine = () => {
    setForm((f) => ({ ...f, items: [...f.items, emptyLine()] }));
  };

  const removeLine = (idx) => {
    setForm((f) => ({
      ...f,
      items: f.items.length <= 1 ? [emptyLine()] : f.items.filter((_, i) => i !== idx)
    }));
  };

  useEffect(() => {
    if (searchIdx == null) {
      setProductHits([]);
      return;
    }
    const q = (form.items[searchIdx]?._search || '').trim();
    if (q.length < 2) {
      setProductHits([]);
      return;
    }
    const tmr = setTimeout(async () => {
      const res = await get(`/products?search=${encodeURIComponent(q)}&limit=20`);
      if (res.success && Array.isArray(res.data)) setProductHits(res.data);
      else setProductHits([]);
    }, 320);
    return () => clearTimeout(tmr);
  }, [searchIdx, form.items]);

  const pickProduct = (idx, product) => {
    const price =
      product.suggestedSellingPrice ??
      product.sellingPrice ??
      product.price ??
      0;
    setLine(idx, {
      productId: product.id,
      productName: product.name,
      unitPrice: parseFloat(price) || 0,
      _search: ''
    });
    setSearchIdx(null);
    setProductHits([]);
  };

  const onCustomerSelect = (e) => {
    const id = e.target.value;
    if (!id) {
      setForm((f) => ({
        ...f,
        customerId: '',
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        customerAddress: ''
      }));
      return;
    }
    const c = customers.find((x) => String(x.id) === String(id));
    if (!c) return;
    setForm((f) => ({
      ...f,
      customerId: String(c.id),
      customerName: c.name || '',
      customerPhone: c.phone || '',
      customerEmail: c.email || '',
      customerAddress: c.address || ''
    }));
  };

  const buildPayload = () => ({
    customerId: form.customerId ? parseInt(form.customerId, 10) : null,
    customerName: form.customerName || null,
    customerPhone: form.customerPhone || null,
    customerEmail: form.customerEmail || null,
    customerAddress: form.customerAddress || null,
    validUntil: form.validUntil || null,
    notes: form.notes || null,
    discountAmount: parseFloat(form.discountAmount) || 0,
    taxAmount: parseFloat(form.taxAmount) || 0,
    status: form.status,
    items: form.items
      .filter((L) => (L.productName || '').trim() || L.productId)
      .map((L) => ({
        productId: L.productId || null,
        productName: (L.productName || '').trim() || 'Item',
        quantity: Math.max(1, parseInt(L.quantity, 10) || 1),
        unitPrice: Math.max(0, parseFloat(L.unitPrice) || 0),
        discountAmount: Math.max(0, parseFloat(L.discountAmount) || 0),
        description: L.description || null
      }))
  });

  const save = async () => {
    const payload = buildPayload();
    if (!payload.items.length) {
      window.alert(t('quotations.needLine') || 'Add at least one line item.');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        const res = await put(`/quotations/${editingId}`, payload);
        if (!res.success) {
          window.alert(res.message || t('quotations.saveFailed') || 'Save failed');
          return;
        }
      } else {
        const res = await post('/quotations', payload);
        if (!res.success) {
          window.alert(res.message || t('quotations.saveFailed') || 'Save failed');
          return;
        }
        if (res.data?.id) setEditingId(res.data.id);
      }
      await loadList();
      window.alert(t('quotations.saved') || 'Quotation saved.');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (id, status) => {
    const res = await patch(`/quotations/${id}/status`, { status });
    if (!res.success) {
      window.alert(res.message || 'Update failed');
      return;
    }
    await loadList();
  };

  const removeDraft = async (id) => {
    if (!window.confirm(t('quotations.confirmDelete') || 'Delete this draft quotation?')) return;
    const res = await del(`/quotations/${id}`);
    if (!res.success) {
      window.alert(res.message || 'Delete failed');
      return;
    }
    await loadList();
    if (editingId === id) {
      setEditorOpen(false);
      setEditingId(null);
    }
  };

  const convertToSale = async (id) => {
    const pm = window.prompt(
      t('quotations.paymentPrompt') || 'Payment method (cash, card, credit, cheque, digital):',
      'cash'
    );
    if (pm == null) return;
    const res = await post(`/quotations/${id}/convert-to-sale`, { paymentMethod: pm.trim() || 'cash' });
    if (!res.success) {
      window.alert(res.message || t('quotations.convertFailed') || 'Convert failed');
      return;
    }
    window.alert(t('quotations.converted') || 'Converted to sale. Check Transaction Report for the new sale.');
    await loadList();
    setEditorOpen(false);
  };

  const inputStyle = {
    padding: '8px 10px',
    borderRadius: 8,
    border: '1px solid var(--border-light)',
    background: 'var(--bg-card)',
    color: 'var(--text-main)',
    width: '100%',
    boxSizing: 'border-box'
  };

  return (
    <div className="pos-container" style={{ padding: 'clamp(12px, 2vw, 24px)', maxWidth: 1400, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
        <h1 className="sales-heading-2" style={{ margin: 0 }}>
          {t('quotations.title') || 'Sales quotations'}
        </h1>
        <button type="button" className="sales-button sales-button-primary" onClick={openNew}>
          {t('quotations.new') || 'New quotation'}
        </button>
      </div>

      <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: 16 }}>
        {t('quotations.intro') ||
          'Create quotes for customers, track status, then convert to a sale when ready (inventory updates on conversion).'}
      </p>

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t('common.loading') || 'Loading…'}</p>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-light)', borderRadius: 12, background: 'var(--bg-card)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ background: 'var(--secondary)', textAlign: 'left' }}>
                <th style={{ padding: 10 }}>{t('quotations.quoteNumber') || 'Quote #'}</th>
                <th style={{ padding: 10 }}>{t('quotations.customer') || 'Customer'}</th>
                <th style={{ padding: 10 }}>{t('quotations.status') || 'Status'}</th>
                <th style={{ padding: 10 }}>{t('quotations.validUntil') || 'Valid until'}</th>
                <th style={{ padding: 10 }}>{t('quotations.net') || 'Net'}</th>
                <th style={{ padding: 10 }}>{t('quotations.actions') || 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((row) => (
                <tr key={row.id} style={{ borderTop: '1px solid var(--border-light)' }}>
                  <td style={{ padding: 10, fontWeight: 600 }}>{row.quoteNumber}</td>
                  <td style={{ padding: 10 }}>{row.customerName || '—'}</td>
                  <td style={{ padding: 10 }}>{row.status}</td>
                  <td style={{ padding: 10 }}>{row.validUntil || '—'}</td>
                  <td style={{ padding: 10 }}>{formatCurrency(row.netAmount, currency)}</td>
                  <td style={{ padding: 10 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <button type="button" className="sales-button sales-button-secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => openEdit(row)}>
                        {t('quotations.edit') || 'Edit'}
                      </button>
                      {row.status !== 'converted' && (
                        <button type="button" className="sales-button sales-button-success" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => convertToSale(row.id)}>
                          {t('quotations.convert') || 'Convert to sale'}
                        </button>
                      )}
                      {row.status === 'draft' && (
                        <button type="button" className="sales-button sales-button-gray" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => removeDraft(row.id)}>
                          {t('quotations.delete') || 'Delete'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && (
            <p style={{ padding: 16, color: 'var(--text-muted)', margin: 0 }}>{t('quotations.empty') || 'No quotations yet.'}</p>
          )}
        </div>
      )}

      {editorOpen && (
        <div
          style={{
            marginTop: 24,
            padding: 20,
            borderRadius: 12,
            border: '1px solid var(--border-light)',
            background: 'var(--bg-card)',
            boxShadow: 'var(--shadow-md)'
          }}
        >
          <h2 className="sales-heading-2" style={{ marginTop: 0 }}>
            {editingId ? `${t('quotations.edit') || 'Edit'} #${editingId}` : t('quotations.new') || 'New quotation'}
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12, marginBottom: 16 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('quotations.customerPick') || 'Customer (directory)'}</span>
              <select value={form.customerId} onChange={onCustomerSelect} style={inputStyle}>
                <option value="">{t('quotations.noCustomer') || '— None / walk-in —'}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('quotations.customerName') || 'Name'}</span>
              <input value={form.customerName} onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))} style={inputStyle} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('quotations.phone') || 'Phone'}</span>
              <input value={form.customerPhone} onChange={(e) => setForm((f) => ({ ...f, customerPhone: e.target.value }))} style={inputStyle} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('quotations.validUntil') || 'Valid until'}</span>
              <input type="date" value={form.validUntil} onChange={(e) => setForm((f) => ({ ...f, validUntil: e.target.value }))} style={inputStyle} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('quotations.status') || 'Status'}</span>
              <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} style={inputStyle}>
                {STATUSES.filter((s) => s !== 'converted').map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, marginBottom: 12 }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{t('quotations.notes') || 'Notes'}</span>
            <textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} rows={2} style={{ ...inputStyle, minHeight: 56 }} />
          </label>

          <h3 style={{ fontSize: '1rem', margin: '16px 0 8px' }}>{t('quotations.lines') || 'Line items'}</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
              <thead>
                <tr style={{ background: 'var(--secondary)' }}>
                  <th style={{ padding: 8, textAlign: 'left' }}>{t('quotations.product') || 'Product'}</th>
                  <th style={{ padding: 8 }}>{t('sales.quantity') || 'Qty'}</th>
                  <th style={{ padding: 8 }}>{t('sales.price') || 'Price'}</th>
                  <th style={{ padding: 8 }}>{t('sales.discount') || 'Disc.'}</th>
                  <th style={{ padding: 8 }} />
                </tr>
              </thead>
              <tbody>
                {form.items.map((line, idx) => (
                  <tr key={idx} style={{ borderTop: '1px solid var(--border-light)' }}>
                    <td style={{ padding: 8, position: 'relative' }}>
                      <input
                        placeholder={t('quotations.searchProduct') || 'Search product…'}
                        value={line._search || line.productName}
                        onFocus={() => setSearchIdx(idx)}
                        onChange={(e) => setLine(idx, { _search: e.target.value, productName: e.target.value })}
                        style={inputStyle}
                      />
                      {searchIdx === idx && productHits.length > 0 && (
                        <div
                          style={{
                            position: 'absolute',
                            zIndex: 20,
                            left: 0,
                            right: 0,
                            top: '100%',
                            maxHeight: 200,
                            overflowY: 'auto',
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-light)',
                            borderRadius: 8,
                            boxShadow: 'var(--shadow-md)'
                          }}
                        >
                          {productHits.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => pickProduct(idx, p)}
                              style={{
                                display: 'block',
                                width: '100%',
                                textAlign: 'left',
                                padding: '8px 10px',
                                border: 'none',
                                background: 'transparent',
                                cursor: 'pointer',
                                color: 'var(--text-main)',
                                fontSize: 13
                              }}
                            >
                              {p.name}{' '}
                              <span style={{ color: 'var(--text-muted)' }}>
                                ({formatCurrency(p.suggestedSellingPrice ?? p.sellingPrice ?? 0, currency)})
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: 8, width: 72 }}>
                      <input
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(e) => setLine(idx, { quantity: e.target.value })}
                        style={inputStyle}
                      />
                    </td>
                    <td style={{ padding: 8, width: 100 }}>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={line.unitPrice}
                        onChange={(e) => setLine(idx, { unitPrice: e.target.value })}
                        style={inputStyle}
                      />
                    </td>
                    <td style={{ padding: 8, width: 90 }}>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={line.discountAmount}
                        onChange={(e) => setLine(idx, { discountAmount: e.target.value })}
                        style={inputStyle}
                      />
                    </td>
                    <td style={{ padding: 8 }}>
                      <button
                        type="button"
                        className="sales-button sales-button-gray"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() => removeLine(idx)}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="sales-button sales-button-secondary" style={{ marginTop: 8 }} onClick={addLine}>
            + {t('quotations.addLine') || 'Add line'}
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 16, alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('quotations.headerDiscount') || 'Quote discount'}</span>
              <input
                type="number"
                min={0}
                step={0.01}
                value={form.discountAmount}
                onChange={(e) => setForm((f) => ({ ...f, discountAmount: e.target.value }))}
                style={{ ...inputStyle, width: 100 }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('quotations.tax') || 'Tax'}</span>
              <input
                type="number"
                min={0}
                step={0.01}
                value={form.taxAmount}
                onChange={(e) => setForm((f) => ({ ...f, taxAmount: e.target.value }))}
                style={{ ...inputStyle, width: 100 }}
              />
            </label>
            <div style={{ marginLeft: 'auto', fontWeight: 700, color: 'var(--text-main)' }}>
              {t('quotations.subtotal') || 'Subtotal'}: {formatCurrency(subtotalPreview, currency)} · {t('quotations.net') || 'Net'}:{' '}
              {formatCurrency(netPreview, currency)}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
            <button type="button" className="sales-button sales-button-primary" disabled={saving} onClick={save}>
              {saving ? '…' : t('quotations.save') || 'Save quotation'}
            </button>
            {editingId && (
              <>
                <button type="button" className="sales-button sales-button-secondary" onClick={() => setStatus(editingId, 'sent')}>
                  {t('quotations.markSent') || 'Mark sent'}
                </button>
                <button type="button" className="sales-button sales-button-success" onClick={() => convertToSale(editingId)}>
                  {t('quotations.convert') || 'Convert to sale'}
                </button>
              </>
            )}
            <button type="button" className="sales-button sales-button-gray" onClick={() => setEditorOpen(false)}>
              {t('quotations.closeEditor') || 'Close'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
