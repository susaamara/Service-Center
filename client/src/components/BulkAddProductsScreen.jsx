import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { get, post } from '../utils/api';

const DEFAULT_COL_WIDTHS = { select: 52, name: 240, barcode: 200, sku: 140, price: 100, costPrice: 95, quantity: 72, unit: 110, discountPct: 80, discountVal: 95, minStock: 85, warehouse: 150, category: 150 };
// Fixed column list: product name, barcode, sku, selling price, cost price, quantity, discount %. Optional columns available via selector.
const DEFAULT_VISIBLE_COLUMNS = ['name', 'barcode', 'price', 'costPrice', 'quantity', 'discountPct'];
const ALL_BULK_COL_KEYS = ['name', 'barcode', 'sku', 'price', 'costPrice', 'quantity', 'unit', 'discountPct', 'discountVal', 'minStock', 'warehouse', 'category'];
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
const MIN_COL_WIDTH = 56;
const RESIZE_HANDLE_WIDTH = 6;

const createEmptyRow = () => ({
  id: `bulk-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  name: '',
  barcode: '',
  sku: '',
  sellingPrice: '',
  quantity: '0',
  unit: 'pcs',
  baseUnitId: '',
  discountPercentage: '',
  discountFixedPrice: '',
  costPrice: '',
  minStockLevel: '',
  warehouseId: '',
  categoryId: '',
  selected: true
});

const BulkAddProductsScreen = () => {
  const { t } = useTranslation();
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [warehouses, setWarehouses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [selectAll, setSelectAll] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [focusedRowIndex, setFocusedRowIndex] = useState(-1);
  const [visibleColumns, setVisibleColumns] = useState(() => [...DEFAULT_VISIBLE_COLUMNS]);
  const [colWidths, setColWidths] = useState(() => ({ ...DEFAULT_COL_WIDTHS }));
  const [columnsPopoverOpen, setColumnsPopoverOpen] = useState(false);
  const [resizing, setResizing] = useState({ colKey: null, startX: 0, startW: 0 });
  const [defaultCategoryId, setDefaultCategoryId] = useState('');
  const [defaultWarehouseId, setDefaultWarehouseId] = useState('');
  const tableBodyRef = useRef(null);
  const columnsPopoverRef = useRef(null);
  const tableContainerRef = useRef(null);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIdx = (currentPage - 1) * pageSize;
  const pageRows = rows.slice(startIdx, startIdx + pageSize);

  useEffect(() => {
    const n = pageRows.length;
    if (n === 0) setFocusedRowIndex(-1);
    else setFocusedRowIndex(prev => (prev < 0 ? 0 : prev >= n ? n - 1 : prev));
  }, [currentPage, pageSize, pageRows.length]);

  const loadWarehouses = useCallback(async () => {
    try {
      const res = await get('/warehouses');
      if (res.success && res.data && res.data.length > 0) setWarehouses(res.data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const res = await get('/categories');
      if (res.success && res.data && Array.isArray(res.data)) setCategories(res.data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const loadUnits = useCallback(async () => {
    try {
      const res = await get('/units');
      if (res.success && Array.isArray(res.data)) setUnits(res.data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    loadWarehouses();
    loadCategories();
    loadUnits();
  }, [loadWarehouses, loadCategories, loadUnits]);

  const addRow = useCallback(() => {
    const row = createEmptyRow();
    if (defaultWarehouseId) row.warehouseId = defaultWarehouseId;
    if (defaultCategoryId) row.categoryId = defaultCategoryId;
    setRows(prev => [...prev, row]);
    setPage(Math.max(1, Math.ceil((rows.length + 1) / pageSize)));
  }, [rows.length, pageSize, defaultWarehouseId, defaultCategoryId]);

  const removeRow = useCallback((id) => {
    setRows(prev => prev.filter(r => r.id !== id));
  }, []);

  const updateRow = useCallback((id, field, value) => {
    setRows(prev => prev.map(r => (r.id === id ? { ...r, [field]: value } : r)));
  }, []);

  const toggleRow = (id) => {
    setRows(prev => {
      const next = prev.map(r => r.id === id ? { ...r, selected: !r.selected } : r);
      const allSelected = next.length > 0 && next.every(r => r.selected);
      setSelectAll(allSelected);
      return next;
    });
  };

  const toggleSelectAll = useCallback(() => {
    setSelectAll(prev => {
      const next = !prev;
      setRows(r => r.map(row => ({ ...row, selected: next })));
      return next;
    });
  }, []);

  const generateBarcodeForRow = (id) => {
    const num = Date.now().toString().slice(-8) + Math.floor(Math.random() * 10);
    const unique = `B${num}`;
    setRows(prev => prev.map(r => r.id === id ? { ...r, barcode: unique } : r));
  };

  const handleSave = async () => {
    const selected = rows.filter(r => r.selected);
    if (selected.length === 0) {
      alert(t('bulkAdd.selectAtLeastOne') || 'Select at least one row to add as product.');
      return;
    }
    setSaving(true);
    let ok = 0;
    let fail = 0;
    for (const row of selected) {
      const name = (row.name || '').trim();
      const sellingPrice = parseFloat(row.sellingPrice);
      if (!name || isNaN(sellingPrice) || sellingPrice < 0) {
        fail++;
        continue;
      }
      try {
        const qty = parseInt(row.quantity, 10);
        const quantity = !isNaN(qty) && qty >= 0 ? qty : 0;
        const discountPct = parseFloat(row.discountPercentage);
        const discountPercentage = !isNaN(discountPct) && discountPct >= 0 && discountPct <= 100 ? discountPct : undefined;
        const discountVal = parseFloat(row.discountFixedPrice);
        const discountFixedPrice = !isNaN(discountVal) && discountVal >= 0 ? discountVal : undefined;
        const costPriceVal = parseFloat(row.costPrice);
        const costPrice = !isNaN(costPriceVal) && costPriceVal >= 0 ? costPriceVal : undefined;
        const minStockVal = parseInt(row.minStockLevel, 10);
        const minStockLevel = !isNaN(minStockVal) && minStockVal >= 0 ? minStockVal : undefined;
        const rowCategoryId = row.categoryId && !isNaN(parseInt(row.categoryId)) ? parseInt(row.categoryId) : null;
        const rowWarehouseId = row.warehouseId && !isNaN(parseInt(row.warehouseId)) ? parseInt(row.warehouseId) : null;
        const baseUnitId = row.baseUnitId && !isNaN(parseInt(row.baseUnitId)) ? parseInt(row.baseUnitId) : null;
        const unit = (row.unit || '').toString().trim() || 'pcs';
        const payload = {
          name,
          sellingPrice,
          quantity,
          ...(row.barcode && row.barcode.trim() ? { barcode: row.barcode.trim() } : {}),
          ...(row.sku && row.sku.trim() ? { sku: row.sku.trim() } : {}),
          ...(rowWarehouseId ? { warehouseId: rowWarehouseId } : {}),
          ...(rowCategoryId ? { categoryId: rowCategoryId } : {}),
          ...(costPrice !== undefined ? { costPrice } : {}),
          ...(minStockLevel !== undefined ? { minStockLevel } : {}),
          ...(unit ? { unit } : {}),
          ...(baseUnitId ? { baseUnitId } : {}),
          ...(discountPercentage !== undefined ? { discountPercentage } : {}),
          ...(discountFixedPrice !== undefined ? { discountFixedPrice } : {})
        };
        const result = await post('/products/create-with-barcode', payload);
        if (result && result.success) {
          ok++;
          setRows(prev => prev.filter(r => r.id !== row.id));
        } else {
          fail++;
        }
      } catch (e) {
        fail++;
      }
    }
    setSaving(false);
    setSelectAll(false);
    if (ok > 0) {
      alert(t('bulkAdd.savedCount', { count: ok }) || `${ok} product(s) created. They appear in the Products tab.`);
    }
    if (fail > 0) {
      alert(t('bulkAdd.failedCount', { count: fail }) || `${fail} row(s) could not be saved. Check name and price.`);
    }
  };

  const colLabel = (key) => {
    const labels = {
      name: t('sales.productName') || 'Product name',
      barcode: t('products.barcode') || 'Barcode',
      sku: t('products.sku') || 'SKU',
      price: t('bulkAdd.sellingPrice') || 'Selling price',
      costPrice: t('products.costPrice') || 'Cost price',
      quantity: t('sales.quantity') || 'Quantity',
      unit: t('products.unit') || 'Unit',
      discountPct: t('dummyProducts.discountPct') || 'Discount %',
      discountVal: t('dummyProducts.discountValue') || 'Discount value',
      minStock: t('products.minStock') || 'Min stock',
      warehouse: t('warehouse.warehouse') || 'Warehouse',
      category: t('products.category') || 'Category'
    };
    return labels[key] || key;
  };

  const toggleColumn = (key) => {
    setVisibleColumns(prev => {
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev;
        return prev.filter(k => k !== key);
      }
      return [...prev, key];
    });
  };

  useEffect(() => {
    if (focusedRowIndex < 0 || !tableBodyRef.current) return;
    const row = tableBodyRef.current.querySelector(`tr[data-row-index="${focusedRowIndex}"]`);
    if (row) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [focusedRowIndex]);

  useEffect(() => {
    if (!columnsPopoverOpen) return;
    const close = (e) => {
      if (columnsPopoverRef.current && !columnsPopoverRef.current.contains(e.target)) setColumnsPopoverOpen(false);
    };
    const t = setTimeout(() => window.addEventListener('click', close), 0);
    return () => { clearTimeout(t); window.removeEventListener('click', close); };
  }, [columnsPopoverOpen]);

  useEffect(() => {
    if (!resizing.colKey) return;
    const onMove = (e) => {
      const delta = e.clientX - resizing.startX;
      const newW = Math.max(MIN_COL_WIDTH, resizing.startW + delta);
      setColWidths(prev => ({ ...prev, [resizing.colKey]: newW }));
    };
    const onUp = () => setResizing({ colKey: null, startX: 0, startW: 0 });
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, [resizing.colKey, resizing.startX, resizing.startW]);

  // Tab and Arrow key navigation between cells when focus is inside the table
  const totalFocusableCols = 1 + visibleColumns.length; // checkbox + visible columns
  useEffect(() => {
    const onCellKey = (e) => {
      const el = e.target;
      const row = el?.getAttribute?.('data-bulk-row');
      const col = el?.getAttribute?.('data-bulk-col');
      if (row == null || col == null) return;
      const r = parseInt(row, 10);
      const c = parseInt(col, 10);
      if (isNaN(r) || isNaN(c)) return;
      const key = e.key;
      let nextR = r, nextC = c;
      if (key === 'Tab') {
        if (e.shiftKey) {
          if (c > 0) nextC = c - 1;
          else if (r > 0) { nextR = r - 1; nextC = totalFocusableCols - 1; }
          else return;
        } else {
          if (c < totalFocusableCols - 1) nextC = c + 1;
          else if (r < pageRows.length - 1) { nextR = r + 1; nextC = 0; }
          else return;
        }
        e.preventDefault();
      } else if (key === 'ArrowRight') {
        if (c < totalFocusableCols - 1) nextC = c + 1;
        else return;
        e.preventDefault();
      } else if (key === 'ArrowLeft') {
        if (c > 0) nextC = c - 1;
        else return;
        e.preventDefault();
      } else if (key === 'ArrowDown') {
        if (r < pageRows.length - 1) nextR = r + 1;
        else return;
        if (el.tagName === 'SELECT') return; // let SELECT use Arrow for options
        e.preventDefault();
      } else if (key === 'ArrowUp') {
        if (r > 0) nextR = r - 1;
        else return;
        if (el.tagName === 'SELECT') return; // let SELECT use Arrow for options
        e.preventDefault();
      } else return;
      const next = tableContainerRef.current?.querySelector(`[data-bulk-row="${nextR}"][data-bulk-col="${nextC}"]`);
      if (next) {
        next.focus();
        setFocusedRowIndex(nextR);
      }
    };
    const container = tableContainerRef.current;
    if (!container) return;
    container.addEventListener('keydown', onCellKey, true);
    return () => container.removeEventListener('keydown', onCellKey, true);
  }, [pageRows.length, totalFocusableCols]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'SELECT' || e.target?.tagName === 'TEXTAREA') return;
      if (e.altKey && e.code === 'KeyN') {
        e.preventDefault();
        document.querySelector('[data-action="bulk-add-row"]')?.click();
        return;
      }
      if (e.altKey && e.code === 'KeyS') {
        e.preventDefault();
        document.querySelector('[data-action="bulk-save"]')?.click();
        return;
      }
      if (e.ctrlKey && e.code === 'KeyA') {
        e.preventDefault();
        toggleSelectAll();
        return;
      }
      if (pageRows.length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        if (e.key === 'ArrowDown') setFocusedRowIndex(prev => (prev < 0 ? 0 : Math.min(prev + 1, pageRows.length - 1)));
        else setFocusedRowIndex(prev => Math.max(prev - 1, 0));
        return;
      }
      if (e.key === 'Enter' && focusedRowIndex >= 0 && pageRows[focusedRowIndex]) {
        e.preventDefault();
        toggleRow(pageRows[focusedRowIndex].id);
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [toggleSelectAll, pageRows, focusedRowIndex, toggleRow]);

  return (
    <div data-screen="bulk-add-products" style={{ height: '100%', minHeight: 0, width: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ flex: 1, minHeight: 0, width: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '0.5rem 1.5rem', boxSizing: 'border-box' }}>
        <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: '1.25rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            <span>{t('products.category') || 'Category'}:</span>
            <select value={defaultCategoryId != null && defaultCategoryId !== '' ? String(defaultCategoryId) : ''} onChange={(e) => {
              const v = e.target.value;
              setDefaultCategoryId(v);
              if (rows.length > 0) setRows(prev => prev.map(r => ({ ...r, categoryId: v })));
            }} className="modern-input" style={{ padding: '6px 10px', minWidth: 160 }}>
              <option value="">{t('common.select') || '—'}</option>
              {categories.filter(c => c.id != null).map(c => (<option key={c.id} value={String(c.id)}>{c.name}</option>))}
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            <span>{t('warehouse.warehouse') || 'Warehouse'}:</span>
            <select value={defaultWarehouseId != null && defaultWarehouseId !== '' ? String(defaultWarehouseId) : ''} onChange={(e) => {
              const v = e.target.value;
              setDefaultWarehouseId(v);
              if (rows.length > 0) setRows(prev => prev.map(r => ({ ...r, warehouseId: v })));
            }} className="modern-input" style={{ padding: '6px 10px', minWidth: 160 }}>
              <option value="">{t('common.select') || '—'}</option>
              {warehouses.filter(w => w.id != null).map(w => (<option key={w.id} value={String(w.id)}>{w.name}</option>))}
            </select>
          </label>
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>({t('bulkAdd.defaultForNewRows') || 'Default for new rows'})</span>
        </div>
        <header style={{ flexShrink: 0, width: '100%', marginBottom: '0.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{t('bulkAdd.title') || 'Bulk Add Products'}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                {t('dummyProducts.rowsPerPage') || 'Rows per page'}:{' '}
                <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="modern-input" style={{ padding: '4px 8px', marginLeft: 4 }}>
                  {PAGE_SIZE_OPTIONS.map(n => (<option key={n} value={n}>{n}</option>))}
                </select>
              </span>
              <div style={{ position: 'relative' }} ref={columnsPopoverRef}>
                <button type="button" className="btn btn-outline-primary" style={{ padding: '6px 12px', fontSize: '0.875rem' }} onClick={() => setColumnsPopoverOpen(v => !v)}>
                  {t('bulkAdd.columns') || 'Columns'} ▾
                </button>
                {columnsPopoverOpen && (
                  <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: 4, padding: '10px 12px', background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: 8, boxShadow: 'var(--shadow-lg)', zIndex: 20, minWidth: 180 }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, marginBottom: 8, color: 'var(--text-muted)' }}>{t('bulkAdd.showColumns') || 'Show columns'}</div>
                    {ALL_BULK_COL_KEYS.map(key => (
                      <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', padding: '4px 0', fontSize: '0.875rem' }}>
                        <input type="checkbox" checked={visibleColumns.includes(key)} onChange={() => toggleColumn(key)} />
                        {colLabel(key)}
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <button type="button" data-action="bulk-add-row" onClick={addRow} className="btn btn-primary" title={t('bulkAdd.addRow') || 'Add row (Alt+N)'} style={{ padding: '6px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                + {t('bulkAdd.addRow') || 'Add row'}
                <kbd style={{ padding: '2px 5px', fontSize: '0.7rem', border: '1px solid rgba(255,255,255,0.5)', borderRadius: 4, background: 'rgba(0,0,0,0.15)', fontWeight: 600 }}>Alt+N</kbd>
              </button>
              <button
                type="button"
                data-action="bulk-save"
                onClick={handleSave}
                disabled={saving || rows.filter(r => r.selected).length === 0}
                className="btn btn-primary"
                title={t('bulkAdd.saveSelectedAsProducts') || 'Save selected as products (Alt+S)'}
                style={{ padding: '6px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                {saving ? (t('common.saving') || 'Saving...') : (t('bulkAdd.saveAsProducts') || 'Save selected as products')}
                {!saving && <kbd style={{ padding: '2px 6px', fontSize: '0.7rem', border: '1px solid rgba(255,255,255,0.5)', borderRadius: 4, background: 'rgba(0,0,0,0.15)', fontWeight: 600 }}>Alt+S</kbd>}
              </button>
            </div>
          </div>
        </header>

        {rows.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem', border: '2px dashed var(--border-light)', borderRadius: 'var(--radius-md)', background: 'var(--bg-main)', color: 'var(--text-muted)' }}>
            <p style={{ margin: 0, fontSize: '1rem' }}>{t('bulkAdd.noRows') || 'No rows yet. Click "Add row" to start.'}</p>
            <button type="button" data-action="bulk-add-row" onClick={addRow} className="btn btn-primary" title={t('bulkAdd.addRow') || 'Add row (Alt+N)'} style={{ padding: '10px 20px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              + {t('bulkAdd.addRow') || 'Add row'} <kbd style={{ padding: '2px 5px', fontSize: '0.7rem', border: '1px solid rgba(255,255,255,0.5)', borderRadius: 4, background: 'rgba(0,0,0,0.15)', fontWeight: 600 }}>Alt+N</kbd>
            </button>
          </div>
        ) : (
          <div style={{ flex: 1, minHeight: 0, width: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                {startIdx + 1}-{Math.min(startIdx + pageSize, rows.length)} {t('dummyProducts.of') || 'of'} {rows.length}
              </span>
            </div>
            {/* Fixed header row - outside scroll so it never moves */}
            <div style={{ flexShrink: 0, overflow: 'hidden', border: '1px solid var(--border-light)', borderBottom: 'none', borderTopLeftRadius: 'var(--radius-md)', borderTopRightRadius: 'var(--radius-md)', background: 'var(--bg-card, #fff)' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', minWidth: '100%' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border-light)' }}>
                    <th style={{ padding: 6, width: colWidths.select, minWidth: 48, textAlign: 'center' }}>
                      <input type="checkbox" checked={selectAll} onChange={toggleSelectAll} title={t('dummyProducts.selectAll') || 'Select all'} />
                    </th>
                    <th style={{ padding: 6, width: 40, minWidth: 40, textAlign: 'center' }} title={t('bulkAdd.removeRow') || 'Remove row'}>—</th>
                    {visibleColumns.map(key => {
                      const align = ['price', 'quantity', 'discountPct', 'discountVal', 'costPrice', 'minStock'].includes(key) ? 'right' : 'left';
                      const w = colWidths[key] ?? DEFAULT_COL_WIDTHS[key] ?? 100;
                      return (
                        <th key={key} style={{ padding: 6, width: w, minWidth: MIN_COL_WIDTH, textAlign: align, verticalAlign: 'middle', position: 'relative' }}>
                          <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: RESIZE_HANDLE_WIDTH }}>{colLabel(key)}</span>
                          <div
                            role="separator"
                            onMouseDown={(e) => { e.preventDefault(); setResizing({ colKey: key, startX: e.clientX, startW: w }); }}
                            style={{ position: 'absolute', top: 0, right: 0, width: RESIZE_HANDLE_WIDTH, height: '100%', cursor: 'col-resize', background: resizing.colKey === key ? 'var(--primary)' : 'transparent' }}
                            title={t('bulkAdd.resizeColumn') || 'Drag to resize'}
                          />
                        </th>
                      );
                    })}
                  </tr>
                </thead>
              </table>
            </div>
            <div ref={tableContainerRef} className="table-container bulk-add-table-container" style={{ flex: 1, minHeight: 0, overflow: 'auto', border: '1px solid var(--border-light)', borderTop: 'none', borderBottomLeftRadius: 'var(--radius-md)', borderBottomRightRadius: 'var(--radius-md)', width: '100%', minWidth: 0 }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', minWidth: '100%' }}>
                <tbody ref={tableBodyRef}>
                  {pageRows.map((row, idx) => (
                    <tr
                      key={row.id}
                      data-row-index={idx}
                      style={{
                        borderBottom: '1px solid var(--border-light)',
                        backgroundColor: idx === focusedRowIndex ? 'var(--primary-subtle)' : undefined,
                        borderLeft: idx === focusedRowIndex ? '4px solid var(--primary)' : '4px solid transparent'
                      }}
                    >
                      <td style={{ padding: 6, width: colWidths.select, minWidth: 48, textAlign: 'center', position: 'sticky', left: 0, zIndex: 1, background: idx === focusedRowIndex ? 'var(--primary-subtle)' : 'var(--bg-main)', boxShadow: '2px 0 0 var(--border-light)' }}>
                        <input type="checkbox" checked={!!row.selected} onChange={() => toggleRow(row.id)} data-bulk-row={idx} data-bulk-col={0} tabIndex={0} />
                      </td>
                      <td style={{ padding: 6, width: 40, minWidth: 40, textAlign: 'center', position: 'sticky', left: colWidths.select, zIndex: 1, background: idx === focusedRowIndex ? 'var(--primary-subtle)' : 'var(--bg-main)', boxShadow: '2px 0 0 var(--border-light)' }}>
                        <button type="button" onClick={() => removeRow(row.id)} className="btn btn-outline-primary" style={{ padding: '4px 8px', fontSize: '0.75rem' }} title={t('bulkAdd.removeRow') || 'Remove row'}>×</button>
                      </td>
                      {visibleColumns.map((key, colIdx) => {
                        const align = ['price', 'quantity', 'discountPct', 'discountVal', 'costPrice', 'minStock'].includes(key) ? 'right' : 'left';
                        const w = colWidths[key] ?? DEFAULT_COL_WIDTHS[key] ?? 100;
                        const baseTd = { padding: 6, width: w, minWidth: MIN_COL_WIDTH, textAlign: align, overflow: 'hidden' };
                        const cellCol = 1 + colIdx;
                        const cellProps = { 'data-bulk-row': idx, 'data-bulk-col': cellCol, tabIndex: 0 };
                        if (key === 'name') return (<td key={key} style={{ ...baseTd, overflow: 'hidden' }}><input type="text" value={row.name} onChange={(e) => updateRow(row.id, 'name', e.target.value)} className="modern-input" style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }} placeholder={t('sales.productName') || 'Name'} {...cellProps} /></td>);
                        if (key === 'barcode') return (<td key={key} style={{ ...baseTd, overflow: 'hidden' }}><div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><input type="text" value={row.barcode} onChange={(e) => updateRow(row.id, 'barcode', e.target.value)} className="modern-input" style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }} placeholder={t('dummyProducts.barcodeAutoPlaceholder') || 'Empty = auto'} {...cellProps} /><button type="button" onClick={() => generateBarcodeForRow(row.id)} className="btn btn-outline-primary" style={{ padding: '4px 8px', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>{t('dummyProducts.genBarcode') || 'Gen'}</button></div></td>);
                        if (key === 'sku') return (<td key={key} style={{ ...baseTd, overflow: 'hidden' }}><input type="text" value={row.sku || ''} onChange={(e) => updateRow(row.id, 'sku', e.target.value)} className="modern-input" style={{ width: '100%', minWidth: 0, boxSizing: 'border-box' }} placeholder={t('products.skuOptional') || 'Optional'} {...cellProps} /></td>);
                        if (key === 'price') return (<td key={key} style={baseTd}><input type="number" step="0.01" min="0" value={row.sellingPrice} onChange={(e) => updateRow(row.id, 'sellingPrice', e.target.value)} className="modern-input" style={{ width: '100%', minWidth: 0, textAlign: 'right', boxSizing: 'border-box' }} placeholder="0" {...cellProps} /></td>);
                        if (key === 'quantity') return (<td key={key} style={baseTd}><input type="number" min="0" value={row.quantity} onChange={(e) => updateRow(row.id, 'quantity', e.target.value)} className="modern-input" style={{ width: '100%', minWidth: 0, textAlign: 'right', boxSizing: 'border-box' }} placeholder="0" {...cellProps} /></td>);
                        if (key === 'unit') {
                          const selectValue = (row.baseUnitId != null && row.baseUnitId !== '') ? String(row.baseUnitId) : '';
                          return (
                            <td key={key} style={baseTd}>
                              <select
                                value={selectValue}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  const unitObj = units.find(u => String(u.id) === String(v)) || null;
                                  updateRow(row.id, 'baseUnitId', v);
                                  updateRow(row.id, 'unit', unitObj?.shortName || 'pcs');
                                }}
                                className="modern-input"
                                style={{ width: '100%', minWidth: 0, padding: '4px 6px', boxSizing: 'border-box' }}
                                {...cellProps}
                              >
                                <option value="">{t('common.select') || '—'}</option>
                                {units.map(u => (
                                  <option key={u.id} value={String(u.id)}>
                                    {u.shortName} ({u.unitName})
                                  </option>
                                ))}
                              </select>
                            </td>
                          );
                        }
                        if (key === 'discountPct') return (<td key={key} style={baseTd}><input type="number" step="0.01" min="0" max="100" value={row.discountPercentage} onChange={(e) => updateRow(row.id, 'discountPercentage', e.target.value)} className="modern-input" style={{ width: '100%', minWidth: 0, textAlign: 'right', boxSizing: 'border-box' }} placeholder="%" {...cellProps} /></td>);
                        if (key === 'discountVal') return (<td key={key} style={baseTd}><input type="number" step="0.01" min="0" value={row.discountFixedPrice} onChange={(e) => updateRow(row.id, 'discountFixedPrice', e.target.value)} className="modern-input" style={{ width: '100%', minWidth: 0, textAlign: 'right', boxSizing: 'border-box' }} placeholder="0" {...cellProps} /></td>);
                        if (key === 'costPrice') return (<td key={key} style={baseTd}><input type="number" step="0.01" min="0" value={row.costPrice} onChange={(e) => updateRow(row.id, 'costPrice', e.target.value)} className="modern-input" style={{ width: '100%', minWidth: 0, textAlign: 'right', boxSizing: 'border-box' }} placeholder="0" {...cellProps} /></td>);
                        if (key === 'minStock') return (<td key={key} style={baseTd}><input type="number" min="0" value={row.minStockLevel} onChange={(e) => updateRow(row.id, 'minStockLevel', e.target.value)} className="modern-input" style={{ width: '100%', minWidth: 0, textAlign: 'right', boxSizing: 'border-box' }} placeholder="0" {...cellProps} /></td>);
                        if (key === 'warehouse') {
                          const whVal = row.warehouseId;
                          const selectValue = (whVal !== undefined && whVal !== null && whVal !== '') ? String(whVal) : '';
                          return (
                            <td key={key} style={baseTd}>
                              <select
                                key={`wh-${row.id}`}
                                value={selectValue}
                                onChange={(e) => { const v = e.target.value; updateRow(row.id, 'warehouseId', v); }}
                                className="modern-input"
                                style={{ width: '100%', minWidth: 0, padding: '4px 6px', boxSizing: 'border-box' }}
                                {...cellProps}
                              >
                                <option value="">{t('common.select') || '—'}</option>
                                {warehouses.filter(w => w.id != null).map(w => (<option key={w.id} value={String(w.id)}>{w.name}</option>))}
                              </select>
                            </td>
                          );
                        }
                        if (key === 'category') {
                          const catVal = row.categoryId;
                          const selectValue = (catVal !== undefined && catVal !== null && catVal !== '') ? String(catVal) : '';
                          return (
                            <td key={key} style={baseTd}>
                              <select
                                key={`cat-${row.id}`}
                                value={selectValue}
                                onChange={(e) => { const v = e.target.value; updateRow(row.id, 'categoryId', v); }}
                                className="modern-input"
                                style={{ width: '100%', minWidth: 0, padding: '4px 6px', boxSizing: 'border-box' }}
                                {...cellProps}
                              >
                                <option value="">{t('common.select') || '—'}</option>
                                {categories.filter(c => c.id != null).map(c => (<option key={c.id} value={String(c.id)}>{c.name}</option>))}
                              </select>
                            </td>
                          );
                        }
                        return <td key={key} style={baseTd}>—</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.35rem', padding: '4px 0' }}>
              <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                {t('dummyProducts.page') || 'Page'} {currentPage} {t('dummyProducts.of') || 'of'} {totalPages} ({rows.length} {t('dummyProducts.rows') || 'rows'})
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button type="button" className="btn btn-outline-primary" style={{ padding: '4px 10px', fontSize: '0.8125rem' }} disabled={currentPage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>{t('dummyProducts.prev') || 'Prev'}</button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let p = totalPages <= 5 ? i + 1 : currentPage <= 3 ? i + 1 : currentPage >= totalPages - 2 ? totalPages - 4 + i : currentPage - 2 + i;
                  return (
                    <button key={p} type="button" className="btn btn-outline-primary" style={{ padding: '4px 8px', minWidth: 32, fontSize: '0.8125rem', fontWeight: p === currentPage ? 700 : 400 }} onClick={() => setPage(p)}>{p}</button>
                  );
                })}
                <button type="button" className="btn btn-outline-primary" style={{ padding: '4px 10px', fontSize: '0.8125rem' }} disabled={currentPage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>{t('dummyProducts.next') || 'Next'}</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BulkAddProductsScreen;
