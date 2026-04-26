import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { get, post } from '../utils/api';
import ProductSearchModal from './ProductSearchModal';

const initialItem = () => ({
  productId: '',
  productSearchText: '',
  quantityReceived: '',
  unitCost: '',
  sellingPrice: '',
  batchNumber: '',
  expiryDate: ''
});

const initialFormData = () => ({
  supplierId: '',
  warehouseId: '',
  defaultCategoryId: '',
  purchaseOrderId: '',
  invoiceNumber: '',
  deliveryNote: '',
  notes: '',
  items: [initialItem()]
});

const GRNAddScreen = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [suppliers, setSuppliers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [batches, setBatches] = useState([]);
  const [formData, setFormData] = useState(initialFormData);
  const [grnSubmitting, setGrnSubmitting] = useState(false);
  const [alert, setAlert] = useState({ show: false, message: '', severity: 'success' });
  const [productSearchForIndex, setProductSearchForIndex] = useState(null);
  const [isProductSearchOpen, setIsProductSearchOpen] = useState(false);
  const [productSuggestionsRowIndex, setProductSuggestionsRowIndex] = useState(null);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0);
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [newSupplier, setNewSupplier] = useState({ name: '', contactPerson: '', phone: '', email: '', address: '' });
  const [supplierSaving, setSupplierSaving] = useState(false);
  const nameInputRef = useRef(null);
  const sellingPriceRefs = useRef([]);
  const productInputRefs = useRef({});

  const warehouseList = useMemo(() => {
    const roots = warehouses.filter(w => !w.parentId).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const children = warehouses.filter(w => w.parentId).sort((a, b) => {
      const pa = warehouses.find(p => p.id === a.parentId)?.name || '';
      const pb = warehouses.find(p => p.id === b.parentId)?.name || '';
      return pa.localeCompare(pb) || (a.name || '').localeCompare(b.name || '');
    });
    return [...roots, ...children];
  }, [warehouses]);

  useEffect(() => {
    const load = async () => {
      try {
        const [supRes, prodRes, batchRes, whRes, catRes] = await Promise.all([
          get('/suppliers'),
          get('/products'),
          get('/batches'),
          get('/warehouses'),
          get('/categories').catch(() => ({ success: false, data: [] }))
        ]);
        setSuppliers(supRes.success ? (supRes.data || []) : []);
        setProducts(prodRes.success ? (prodRes.data || []) : []);
        setBatches(batchRes.success ? (batchRes.data || []) : []);
        setWarehouses(whRes.success ? (whRes.data || []) : []);
        setCategories(catRes?.success && Array.isArray(catRes.data) ? catRes.data : []);
      } catch (err) {
        console.error(err);
        showAlertFn(t('messages.networkError') || 'Network error', 'error');
      }
    };
    load();
  }, []);

  const showAlertFn = useCallback((message, severity = 'success') => {
    setAlert({ show: true, message, severity });
    setTimeout(() => setAlert({ show: false, message: '', severity: 'success' }), 5000);
  }, []);

  const toNumber = (value, defaultValue = 0) => {
    if (value === null || value === undefined) return defaultValue;
    const num = parseFloat(value);
    return isNaN(num) ? defaultValue : num;
  };

  const goBack = () => setSearchParams({ tab: 'grn_list' }, { replace: true });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index][field] = value;
    setFormData(prev => ({ ...prev, items: newItems }));
  };

  const addItem = useCallback(() => {
    setFormData(prev => ({
      ...prev,
      items: [...prev.items, initialItem()]
    }));
  }, []);

  const removeItem = (index) => {
    const newItems = formData.items.filter((_, i) => i !== index);
    setFormData(prev => ({ ...prev, items: newItems }));
  };

  const getProductBatches = (productId) => batches.filter(b => b.productId === parseInt(productId));

  const defaultCategoryId = formData.defaultCategoryId || '';
  const getProductSuggestions = useCallback((index) => {
    const item = formData.items[index];
    if (!item) return [];
    const term = (item.productId ? (products.find(p => p.id === Number(item.productId))?.name || '') : (item.productSearchText || '')).trim().toLowerCase();
    let list = products;
    if (defaultCategoryId) {
      list = list.filter(p => (p.categoryId != null ? String(p.categoryId) : p.category?.id != null ? String(p.category.id) : '') === String(defaultCategoryId));
    }
    if (!term) return list.slice(0, 10);
    return list.filter(p =>
      (p.name || '').toLowerCase().includes(term) ||
      (p.barcode || '').toLowerCase().includes(term) ||
      (p.sku || '').toLowerCase().includes(term)
    ).slice(0, 10);
  }, [formData.items, formData.defaultCategoryId, products, defaultCategoryId]);

  const handleSelectProduct = useCallback((index, product) => {
    setFormData(prev => {
      const newItems = [...prev.items];
      if (newItems[index]) {
        newItems[index] = {
          ...newItems[index],
          productId: product.id,
          productSearchText: '',
          unitCost: newItems[index].unitCost || product.costPrice || '',
          sellingPrice: newItems[index].sellingPrice ?? product.sellingPrice ?? product.price ?? ''
        };
      }
      return { ...prev, items: newItems };
    });
    setProductSuggestionsRowIndex(null);
    setSelectedSuggestionIndex(0);
  }, []);

  const copyPreviousGRN = async () => {
    try {
      const res = await get('/grns/last');
      if (res.success && res.data) {
        const last = res.data;
        setFormData({
          supplierId: last.supplierId || '',
          warehouseId: last.warehouseId || '',
          purchaseOrderId: last.purchaseOrderId || '',
          invoiceNumber: last.invoiceNumber || '',
          deliveryNote: last.deliveryNote || '',
          notes: last.notes || '',
          items: last.items?.map(it => ({
            ...initialItem(),
            productId: it.productId || '',
            quantityReceived: it.quantityReceived || '',
            unitCost: it.unitCost || '',
            sellingPrice: it.sellingPrice || '',
            batchNumber: it.batchNumber || '',
            expiryDate: it.expiryDate ? it.expiryDate.split('T')[0] : ''
          })) || [initialItem()]
        });
        showAlertFn(t('grn.copySuccess') || 'Previous GRN copied');
      } else {
        showAlertFn(t('messages.noData') || 'No previous GRN found', 'warning');
      }
    } catch (err) {
      showAlertFn(t('messages.networkError') || 'Error', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (grnSubmitting) return;
    setGrnSubmitting(true);
    try {
      const validItems = formData.items
        .filter(item => item.productId && item.quantityReceived && item.unitCost)
        .map(item => ({
          ...item,
          productId: toNumber(item.productId),
          quantityReceived: toNumber(item.quantityReceived),
          unitCost: toNumber(item.unitCost),
          sellingPrice: item.sellingPrice ? toNumber(item.sellingPrice) : null,
          batchNumber: item.batchNumber?.trim() || null,
          expiryDate: item.expiryDate || null
        }));
      if (validItems.length === 0) {
        showAlertFn(t('grn.addOneItem') || 'Please add at least one valid item', 'error');
        setGrnSubmitting(false);
        return;
      }
      const payload = {
        ...formData,
        supplierId: toNumber(formData.supplierId),
        warehouseId: formData.warehouseId ? toNumber(formData.warehouseId) : null,
        items: validItems
      };
      const response = await post('/grns', payload);
      if (response.success) {
        showAlertFn(t('messages.saveSuccess') || 'Saved');
        setFormData(initialFormData());
        goBack();
      } else {
        showAlertFn(response.message || 'Error creating GRN', 'error');
      }
    } catch (err) {
      console.error(err);
      showAlertFn(err.response?.data?.message || t('messages.networkError') || 'Error', 'error');
    } finally {
      setGrnSubmitting(false);
    }
  };

  const handleAddProductFromSearch = (product, quantity) => {
    if (productSearchForIndex === null) return;
    const qty = parseInt(quantity, 10) || 1;
    const newItems = [...formData.items];
    const idx = productSearchForIndex;
    if (newItems[idx]) {
      newItems[idx] = {
        ...newItems[idx],
        productId: product.id,
        quantityReceived: qty,
        unitCost: product.costPrice || newItems[idx].unitCost || 0,
        sellingPrice: product.sellingPrice ?? newItems[idx].sellingPrice ?? ''
      };
      setFormData(prev => ({ ...prev, items: newItems }));
    }
    setProductSearchForIndex(null);
    setIsProductSearchOpen(false);
  };

  const handleSupplierSubmit = async (e) => {
    e.preventDefault();
    if (supplierSaving || !newSupplier.name.trim()) return;
    setSupplierSaving(true);
    try {
      const payload = {
        name: newSupplier.name.trim(),
        contactPerson: newSupplier.contactPerson?.trim(),
        phone: newSupplier.phone?.trim(),
        email: newSupplier.email?.trim(),
        address: newSupplier.address?.trim()
      };
      const res = await post('/suppliers', payload);
      if (res.success) {
        showAlertFn(t('messages.saveSuccess'));
        setShowSupplierModal(false);
        if (res.data) setFormData(prev => ({ ...prev, supplierId: res.data.id }));
        setNewSupplier({ name: '', contactPerson: '', phone: '', email: '', address: '' });
        setSuppliers(prev => [...prev, res.data].filter(Boolean));
      } else {
        showAlertFn(res.message || 'Failed', 'error');
      }
    } catch (err) {
      showAlertFn(t('messages.saveError') || 'Error', 'error');
    } finally {
      setSupplierSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (!e.altKey || !e.code) return;
      if (e.code === 'KeyN') { e.preventDefault(); addItem(); return; }
      if (e.code === 'KeyC') { e.preventDefault(); copyPreviousGRN(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addItem]);

  useEffect(() => {
    setSelectedSuggestionIndex(0);
  }, [productSuggestionsRowIndex]);

  useEffect(() => {
    if (productSuggestionsRowIndex == null) return;
    const suggestions = getProductSuggestions(productSuggestionsRowIndex);
    const handleKey = (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSuggestionIndex(i => (i < suggestions.length - 1 ? i + 1 : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSuggestionIndex(i => (i > 0 ? i - 1 : suggestions.length - 1));
      } else if (e.key === 'Enter' && suggestions[selectedSuggestionIndex]) {
        e.preventDefault();
        handleSelectProduct(productSuggestionsRowIndex, suggestions[selectedSuggestionIndex]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setProductSuggestionsRowIndex(null);
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [productSuggestionsRowIndex, selectedSuggestionIndex, getProductSuggestions, handleSelectProduct]);

  return (
    <div data-screen="grn-add" style={{ height: '100%', minHeight: 0, width: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '0.5rem 1.5rem', boxSizing: 'border-box' }}>
        {alert.show && (
          <div className={`alert alert-${alert.severity}`} style={{ marginBottom: 8 }}>
            {alert.message}
          </div>
        )}

        <header style={{ flexShrink: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button type="button" className="btn btn-outline-secondary" onClick={goBack} style={{ padding: '6px 12px', fontSize: '0.875rem' }}>
              ← {t('common.close')} / {t('grn.grnData') || 'GRN list'}
            </button>
            <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{t('grn.createTitle') || 'Create GRN'}</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn btn-outline-primary" onClick={addItem} style={{ padding: '6px 14px', fontSize: '0.875rem' }}>
              + {t('common.add')} {t('grn.items')} <kbd style={{ fontSize: 10 }}>Alt+N</kbd>
            </button>
            <button type="button" className="btn btn-outline-secondary" onClick={copyPreviousGRN} style={{ padding: '6px 14px', fontSize: '0.875rem' }}>
              {t('grn.copyLastGRN')} Alt+C
            </button>
            <button
              type="submit"
              form="grn-add-form"
              data-pos-action="save"
              className="btn btn-primary"
              disabled={grnSubmitting}
              style={{ padding: '6px 14px', fontSize: '0.875rem' }}
            >
              {grnSubmitting ? t('common.loading') : t('grn.saveGRN')} <kbd style={{ fontSize: 10 }}>F10</kbd>
            </button>
          </div>
        </header>

        <form id="grn-add-form" onSubmit={handleSubmit} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: '1.25rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              <span>{t('grn.supplierName') || 'Supplier name'} *</span>
              <select
                name="supplierId"
                value={formData.supplierId}
                onChange={handleInputChange}
                required
                ref={nameInputRef}
                className="modern-input"
                style={{ padding: '6px 10px', minWidth: 180 }}
              >
                <option value="">{t('grn.selectSupplier') || 'Select Supplier'}</option>
                {suppliers.map(s => (<option key={s.id} value={s.id}>{s.name}</option>))}
              </select>
            </label>
            <button type="button" onClick={() => setShowSupplierModal(true)} className="btn btn-sm btn-outline-primary" style={{ padding: '4px 10px', fontSize: '0.8125rem' }}>
              + {t('grn.newSupplier') || 'New Supplier'}
            </button>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              <span>{t('warehouse.destination') || 'Warehouse'}:</span>
              <select name="warehouseId" value={formData.warehouseId} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', minWidth: 160 }}>
                <option value="">{t('warehouse.selectWarehouse') || 'Select Warehouse'}</option>
                {warehouseList.map(w => (
                  <option key={w.id} value={w.id}>{w.name} {w.location ? `(${w.location})` : ''}</option>
                ))}
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              <span>{t('products.category') || 'Category'}:</span>
              <select name="defaultCategoryId" value={formData.defaultCategoryId || ''} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', minWidth: 160 }}>
                <option value="">{t('common.select') || '—'}</option>
                {categories.filter(c => c.id != null).map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>({t('bulkAdd.defaultForNewRows') || 'Default for new rows'})</span>
            {warehouses.length === 0 && <small style={{ color: 'var(--error)' }}>{t('warehouse.addFirst') || 'Add a warehouse first'}</small>}
          </div>

          <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
              <span style={{ minWidth: '80px' }}>{t('grn.purchaseOrder')}</span>
              <input type="text" name="purchaseOrderId" value={formData.purchaseOrderId} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', width: 120 }} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
              <span style={{ minWidth: '70px' }}>{t('grn.invoiceNo')}</span>
              <input type="text" name="invoiceNumber" value={formData.invoiceNumber} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', width: 120 }} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
              <span style={{ minWidth: '75px' }}>{t('grn.deliveryNote')}</span>
              <input type="text" name="deliveryNote" value={formData.deliveryNote} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', width: 120 }} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', flex: 1, minWidth: 120 }}>
              <span>{t('grn.notes')}</span>
              <input type="text" name="notes" value={formData.notes} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', flex: 1 }} placeholder={t('grn.notesOptional') || 'Optional'} />
            </label>
          </div>

          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', marginTop: '8px' }}>
            <div style={{ flexShrink: 0, marginBottom: '6px', fontSize: '0.875rem', fontWeight: 600 }}>{t('grn.items')}</div>
            <div style={{ flexShrink: 0, overflow: 'hidden', border: '1px solid var(--border-light)', borderBottom: 'none', borderTopLeftRadius: 'var(--radius-md)', borderTopRightRadius: 'var(--radius-md)', background: 'var(--bg-card)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', minWidth: '800px' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border-light)' }}>
                    <th style={{ padding: 8, width: '22%', textAlign: 'left', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('products.productName')} *</th>
                    <th style={{ padding: 8, width: '10%', textAlign: 'right', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('grn.quantity')}</th>
                    <th style={{ padding: 8, width: '12%', textAlign: 'right', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('products.costPrice')}</th>
                    <th style={{ padding: 8, width: '12%', textAlign: 'right', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('products.sellingPrice')}</th>
                    <th style={{ padding: 8, width: '12%', textAlign: 'left', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('warehouse.batchNo') || 'Batch'}</th>
                    <th style={{ padding: 8, width: '12%', textAlign: 'left', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('warehouse.expiryDate') || 'Expiry'}</th>
                    <th style={{ padding: 8, width: '8%', textAlign: 'center', fontSize: '0.75rem', textTransform: 'uppercase' }}></th>
                  </tr>
                </thead>
              </table>
            </div>
            <div style={{ flex: 1, minHeight: 200, overflow: 'auto', border: '1px solid var(--border-light)', borderTop: 'none', borderBottomLeftRadius: 'var(--radius-md)', borderBottomRightRadius: 'var(--radius-md)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', minWidth: '800px' }}>
                <tbody>
                  {formData.items.map((item, index) => {
                    const productBatches = getProductBatches(item.productId);
                    const prod = products.find(p => p.id === Number(item.productId));
                    const unitLabel = prod ? (prod.baseUnit?.shortName || prod.unit || 'pcs') : '';
                    const productDisplayValue = item.productId ? (prod?.name || '') : (item.productSearchText || '');
                    const suggestions = getProductSuggestions(index);
                    const showSuggestions = productSuggestionsRowIndex === index && suggestions.length > 0;
                    return (
                      <tr key={index} style={{ borderBottom: '1px solid var(--border-light)' }}>
                        <td style={{ padding: 6, width: '22%', verticalAlign: 'middle', position: 'relative' }}>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
                              <input
                                type="text"
                                ref={el => { productInputRefs.current[index] = el; }}
                                value={productDisplayValue}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  handleItemChange(index, 'productSearchText', v);
                                  handleItemChange(index, 'productId', '');
                                  setProductSuggestionsRowIndex(index);
                                  setSelectedSuggestionIndex(0);
                                }}
                                onFocus={() => { setProductSuggestionsRowIndex(index); setSelectedSuggestionIndex(0); }}
                                onBlur={() => setTimeout(() => setProductSuggestionsRowIndex(null), 150)}
                                placeholder={t('grn.selectOrSearch') || 'Type product name or barcode...'}
                                className="modern-input"
                                style={{ width: '100%', padding: '6px 8px', boxSizing: 'border-box' }}
                              />
                              {showSuggestions && (
                                <div
                                  style={{
                                    position: 'absolute',
                                    left: 0,
                                    right: 0,
                                    top: '100%',
                                    marginTop: 2,
                                    maxHeight: 200,
                                    overflowY: 'auto',
                                    background: 'var(--bg-card)',
                                    border: '1px solid var(--border-light)',
                                    borderRadius: 'var(--radius-md)',
                                    boxShadow: 'var(--shadow-lg)',
                                    zIndex: 20
                                  }}
                                >
                                  {suggestions.map((p, si) => (
                                    <div
                                      key={p.id}
                                      role="button"
                                      tabIndex={-1}
                                      onMouseDown={(e) => { e.preventDefault(); handleSelectProduct(index, p); }}
                                      style={{
                                        padding: '8px 10px',
                                        cursor: 'pointer',
                                        background: si === selectedSuggestionIndex ? 'var(--primary-subtle)' : 'transparent',
                                        borderBottom: si < suggestions.length - 1 ? '1px solid var(--border-light)' : 'none',
                                        fontSize: '0.8125rem'
                                      }}
                                    >
                                      {p.name} {p.barcode ? `(${p.barcode})` : ''}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                            <button type="button" className="btn btn-outline-primary" onClick={() => { setProductSearchForIndex(index); setIsProductSearchOpen(true); }} style={{ padding: '4px 8px', fontSize: '0.75rem', whiteSpace: 'nowrap' }} title={t('grn.searchProduct')}>{t('grn.searchProduct') || 'Search'}</button>
                          </div>
                          {productBatches.length > 0 && (
                            <div style={{ marginTop: 4, fontSize: '11px', color: 'var(--text-muted)' }}>
                              {productBatches.length} batch(es). Last: {productBatches[0]?.batchNumber}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: 6, width: '10%', textAlign: 'right' }}>
                          <input type="number" value={item.quantityReceived} onChange={(e) => handleItemChange(index, 'quantityReceived', e.target.value)} required className="modern-input" style={{ width: '100%', padding: '6px', textAlign: 'right', boxSizing: 'border-box' }} placeholder={unitLabel} title={unitLabel} />
                        </td>
                        <td style={{ padding: 6, width: '12%', textAlign: 'right' }}>
                          <input type="number" step="0.01" value={item.unitCost} onChange={(e) => handleItemChange(index, 'unitCost', e.target.value)} required className="modern-input" style={{ width: '100%', padding: '6px', textAlign: 'right', boxSizing: 'border-box' }} />
                        </td>
                        <td style={{ padding: 6, width: '12%', textAlign: 'right' }}>
                          <input type="number" step="0.01" value={item.sellingPrice} onChange={(e) => handleItemChange(index, 'sellingPrice', e.target.value)} ref={el => { sellingPriceRefs.current[index] = el; }} className="modern-input highlight-input" style={{ width: '100%', padding: '6px', textAlign: 'right', boxSizing: 'border-box' }} />
                        </td>
                        <td style={{ padding: 6, width: '12%' }}>
                          <input type="text" value={item.batchNumber} onChange={(e) => handleItemChange(index, 'batchNumber', e.target.value)} className="modern-input" style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} placeholder={t('warehouse.batchNoOptional') || 'Optional'} />
                        </td>
                        <td style={{ padding: 6, width: '12%' }}>
                          <input type="date" value={item.expiryDate || ''} onChange={(e) => handleItemChange(index, 'expiryDate', e.target.value)} className="modern-input" style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} />
                        </td>
                        <td style={{ padding: 6, width: '8%', textAlign: 'center' }}>
                          {formData.items.length > 1 && (
                            <button type="button" className="btn btn-outline-danger" onClick={() => removeItem(index)} style={{ padding: '4px 8px', fontSize: '0.75rem' }} title={t('common.delete')}>×</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </form>
      </div>

      {isProductSearchOpen && (
        <ProductSearchModal
          isOpen={isProductSearchOpen}
          onClose={() => { setProductSearchForIndex(null); setIsProductSearchOpen(false); }}
          onAddProduct={handleAddProductFromSearch}
          quantity={1}
        />
      )}

      {showSupplierModal && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>{t('grn.newSupplier') || 'New Supplier'}</h3>
              <button className="modal-close" onClick={() => { setShowSupplierModal(false); }}>×</button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleSupplierSubmit}>
                <div className="form-group">
                  <label>{t('grn.supplierName') || 'Supplier name'} *</label>
                  <input type="text" value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} required className="modern-input" style={{ width: '100%', padding: '8px' }} />
                </div>
                <div className="form-group">
                  <label>{t('suppliers.contactPerson') || 'Contact Person'}</label>
                  <input type="text" value={newSupplier.contactPerson} onChange={(e) => setNewSupplier({ ...newSupplier, contactPerson: e.target.value })} className="modern-input" style={{ width: '100%', padding: '8px' }} />
                </div>
                <div className="form-group">
                  <label>{t('common.phone') || 'Phone'}</label>
                  <input type="text" value={newSupplier.phone} onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })} className="modern-input" style={{ width: '100%', padding: '8px' }} />
                </div>
                <div className="form-group">
                  <label>{t('customers.email') || 'Email'}</label>
                  <input type="email" value={newSupplier.email} onChange={(e) => setNewSupplier({ ...newSupplier, email: e.target.value })} className="modern-input" style={{ width: '100%', padding: '8px' }} />
                </div>
                <div className="form-group">
                  <label>{t('customers.address') || 'Address'}</label>
                  <input type="text" value={newSupplier.address} onChange={(e) => setNewSupplier({ ...newSupplier, address: e.target.value })} className="modern-input" style={{ width: '100%', padding: '8px' }} />
                </div>
                <div className="modal-footer" style={{ marginTop: 16, gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowSupplierModal(false)}>{t('common.cancel')}</button>
                  <button type="submit" className="btn btn-primary" disabled={supplierSaving}>{supplierSaving ? t('common.loading') : t('common.save')}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GRNAddScreen;
