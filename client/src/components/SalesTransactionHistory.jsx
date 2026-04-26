import React, { useState, useEffect, useRef } from 'react';
import { get, del } from '../utils/api';
import { formatCurrency } from '../utils/currency';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import ReceiptPrinter from './ReceiptPrinter';

const SalesTransactionHistory = ({ isOpen, onClose, onEditSale }) => {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { canDelete } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [searchTerm, setSearchTerm] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [receiptData, setReceiptData] = useState(null);
  const receiptPrinterRef = useRef(null);
  const selectedRowRef = useRef(null);
  const tableBodyRef = useRef(null);
  const [viewDetailTx, setViewDetailTx] = useState(null);
  const [viewDetailItems, setViewDetailItems] = useState(null);
  const [viewDetailLoading, setViewDetailLoading] = useState(false);

  const extractVehicleNumber = (notes) => {
    const s = (notes || '').toString();
    const m = s.match(/vehicle\s*:\s*([^\|,\n]+)/i);
    return m ? String(m[1]).trim() : '';
  };

  useEffect(() => {
    if (isOpen) {
      fetchTransactions();
    }
  }, [isOpen]);

  const fetchTransactions = async () => {
    try {
      setLoading(true);
      const listLimit = 50;
      const [liveSales, dummySales] = await Promise.all([
        get(`/sales?limit=${listLimit}`),
        get(`/dummy-transactions?limit=${listLimit}`)
      ]);

      let allTransactions = [];

      if (liveSales.success) {
        allTransactions = allTransactions.concat(
          liveSales.data.map(sale => ({
            id: sale.id,
            transactionId: sale.transactionId,
            type: 'LIVE',
            saleType: (sale.type || 'sale').toString().toUpperCase(),
            date: sale.createdAt,
            amount: sale.netAmount,
            paymentMethod: sale.paymentMethod,
            status: sale.status,
            cashier: sale.user ? `${sale.user.firstName} ${sale.user.lastName}` : 'Unknown',
            customerPhone: sale.customerPhone || '',
            vehicleNumber: extractVehicleNumber(sale.customerNotes || sale.notes || ''),
            items: sale.items ? sale.items.length : 0,
            originalData: sale
          }))
        );
      }

      if (dummySales.success) {
        allTransactions = allTransactions.concat(
          dummySales.data.map(transaction => {
            const u = transaction.user || transaction.User;
            const cashierFromUser = u ? [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username : null;
            const cashier = cashierFromUser || transaction.payload?.cashier || 'Unknown';
            const payloadType = transaction.payload?.type || 'sale';
            return {
              id: `dummy-${transaction.id}`,
              transactionId: transaction.transactionId,
              type: 'DUMMY',
              saleType: String(payloadType).toUpperCase(),
              date: transaction.createdAt,
              amount: transaction.netTotal ?? transaction.totalAmount,
              paymentMethod: transaction.paymentMethod,
              status: 'completed',
              cashier,
              customerPhone: transaction.payload?.customerPhone || '',
              vehicleNumber: extractVehicleNumber(transaction.payload?.customerNotes || transaction.payload?.notes || ''),
              items: transaction.payload?.items?.length ?? 1,
              originalData: transaction
            };
          })
        );
      }

      allTransactions.sort((a, b) => new Date(b.date) - new Date(a.date));
      
      setTransactions(allTransactions);
      setSelectedIndex(allTransactions.length > 0 ? 0 : -1);
    } catch (error) {
      console.error('Error fetching transactions:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredTransactions = transactions.filter(transaction => {
    const q = (searchTerm || '').toLowerCase();
    if (!q) return true;
    return (
      (transaction.transactionId || '').toLowerCase().includes(q) ||
      (transaction.cashier || '').toLowerCase().includes(q) ||
      (transaction.saleType || '').toLowerCase().includes(q) ||
      (transaction.customerPhone || '').toLowerCase().includes(q) ||
      (transaction.vehicleNumber || '').toLowerCase().includes(q)
    );
  });

  // Load items for view-detail modal (LIVE: from originalData or fetch; DUMMY: from payload or fetch)
  useEffect(() => {
    if (!viewDetailTx) {
      setViewDetailItems(null);
      return;
    }
    if (viewDetailTx.type === 'DUMMY') {
      const raw = viewDetailTx.originalData?.payload?.items;
      if (Array.isArray(raw) && raw.length > 0) {
        const items = raw.map((it) => {
          const qty = parseInt(it.quantity, 10) || 0;
          const unitPrice = parseFloat(it.unitPrice ?? it.price ?? 0) || 0;
          const totalPrice = parseFloat(it.totalPrice) || (qty * unitPrice);
          return {
            name: it.name || it.product?.name || t('common.product') || 'Product',
            quantity: qty,
            unitPrice,
            totalPrice,
          };
        });
        setViewDetailItems(items);
        return;
      }
      const id = String(viewDetailTx.id).replace('dummy-', '');
      setViewDetailLoading(true);
      setViewDetailItems(null);
      get(`/dummy-transactions/${id}`)
        .then((res) => {
          if (!res?.success || !res.data) return;
          const raw = res.data.payload?.items || [];
          const items = raw.map((it) => {
            const qty = parseInt(it.quantity, 10) || 0;
            const unitPrice = parseFloat(it.unitPrice ?? it.price ?? 0) || 0;
            const totalPrice = parseFloat(it.totalPrice) || (qty * unitPrice);
            return {
              name: it.name || it.product?.name || t('common.product') || 'Product',
              quantity: qty,
              unitPrice,
              totalPrice,
            };
          });
          setViewDetailItems(items);
        })
        .catch(() => setViewDetailItems([]))
        .finally(() => setViewDetailLoading(false));
      return;
    }
    if (viewDetailTx.type === 'LIVE') {
      const raw = viewDetailTx.originalData?.items;
      if (Array.isArray(raw) && raw.length > 0) {
        const items = raw.map((it) => ({
          name: it.product?.name || it.name || t('common.product') || 'Product',
          quantity: parseInt(it.quantity, 10) || 0,
          unitPrice: parseFloat(it.unitPrice) || 0,
          totalPrice: parseFloat(it.totalPrice) || 0,
        }));
        setViewDetailItems(items);
        return;
      }
      const id = viewDetailTx.originalData?.id || viewDetailTx.id;
      if (!id) {
        setViewDetailItems([]);
        return;
      }
      setViewDetailLoading(true);
      setViewDetailItems(null);
      get(`/sales/${id}`)
        .then((res) => {
          if (!res?.success || !res.data?.items) return;
          const items = (res.data.items || []).map((it) => ({
            name: it.product?.name || it.name || t('common.product') || 'Product',
            quantity: parseInt(it.quantity, 10) || 0,
            unitPrice: parseFloat(it.unitPrice) || 0,
            totalPrice: parseFloat(it.totalPrice) || 0,
          }));
          setViewDetailItems(items);
        })
        .catch(() => setViewDetailItems([]))
        .finally(() => setViewDetailLoading(false));
    }
  }, [viewDetailTx?.id, viewDetailTx?.type, t]);

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedTransactions = filteredTransactions.slice(startIndex, endIndex);

  useEffect(() => {
    // Reset to first page when search term changes or list shrinks
    setCurrentPage(1);
  }, [searchTerm, transactions.length]);

  // Keep selected row in range; when there are rows and none selected, select first
  useEffect(() => {
    const n = paginatedTransactions.length;
    if (n === 0) setSelectedIndex(-1);
    else if (selectedIndex >= n) setSelectedIndex(n - 1);
    else if (selectedIndex < 0) setSelectedIndex(0);
  }, [paginatedTransactions.length, selectedIndex]);

  // Scroll selected row into view when arrow keys change selection
  useEffect(() => {
    if (selectedIndex >= 0 && selectedRowRef.current) {
      selectedRowRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedIndex]);

  // Normalize LIVE or DUMMY transaction into the shape ReceiptPrinter expects (items, netAmount, user, etc.)
  const normalizeForReceipt = (transaction) => {
    if (!transaction?.originalData) return null;
    const raw = transaction.originalData;
    if (transaction.type === 'LIVE') {
      return {
        ...raw,
        items: Array.isArray(raw.items) ? raw.items : [],
        netAmount: raw.netAmount ?? raw.netTotal,
        createdAt: raw.createdAt,
        user: raw.user
      };
    }
    // DUMMY: items and totals are inside payload
    const payload = raw.payload || {};
    const items = Array.isArray(payload.items) ? payload.items : [];
    return {
      id: raw.id,
      transactionId: raw.transactionId,
      createdAt: raw.createdAt,
      items,
      netAmount: Number(raw.totalAmount) || Number(payload.netTotal) || 0,
      discountAmount: payload.discountAmount,
      taxAmount: payload.taxAmount,
      user: raw.user ? { username: raw.user.username } : { username: 'Unknown' },
      type: payload.type || 'sale'
    };
  };

  const handleReprint = (transaction) => {
    if (!transaction) return;
    const data = normalizeForReceipt(transaction);
    if (!data) return;
    setReceiptData(data);
    setShowReceipt(true);
    setIsPrinting(true);
  };

  const handleDelete = async (transaction) => {
    if (!transaction) return;
    if (!window.confirm(t('history.confirmDelete'))) return;
    try {
      setDeletingId(transaction.id);
      let result;
      if (transaction.type === 'LIVE') {
        result = await del(`/sales/${transaction.originalData.id}`);
      } else {
        const rawId = String(transaction.id).replace('dummy-', '');
        result = await del(`/dummy-transactions/${rawId}`);
      }
      if (result && result.success) {
        setTransactions(prev => prev.filter(t => t.id !== transaction.id));
      } else if (result && !result.success && /not found|404/i.test(String(result.message || ''))) {
        setTransactions(prev => prev.filter(t => t.id !== transaction.id));
      } else {
        alert(result?.message || 'Failed to delete transaction');
      }
    } catch (err) {
      const msg = String(err?.message || err?.response?.data?.message || '');
      if (/not found|404/i.test(msg)) {
        setTransactions(prev => prev.filter(t => t.id !== transaction.id));
      } else {
        console.error('Delete failed', err);
        alert('Failed to delete transaction');
      }
    } finally {
      setDeletingId(null);
    }
  };

  // Arrow keys: select row. Letter shortcuts match Actions column: V View, E Edit, R/P Reprint, Del Delete
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      const inInput = e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable;
      // Arrow keys: always handle in this modal so list selection works even when search input is focused
      if (e.key === 'ArrowDown' && paginatedTransactions.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex(prev => (prev < 0 ? 0 : Math.min(prev + 1, paginatedTransactions.length - 1)));
        return;
      }
      if (e.key === 'ArrowUp' && paginatedTransactions.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex(prev => Math.max(prev - 1, 0));
        return;
      }
      // When view popup is open, Esc only closes the view popup (not the history modal)
      if (e.key === 'Escape' && viewDetailTx) {
        e.preventDefault();
        e.stopPropagation();
        setViewDetailTx(null);
        return;
      }
      if (inInput) {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      // When view popup is open: E = Edit this transaction and close
      if (viewDetailTx && e.key.toLowerCase() === 'e' && onEditSale) {
        e.preventDefault();
        onEditSale(viewDetailTx.originalData);
        setViewDetailTx(null);
        return;
      }
      // V or Enter: View (open view-detail modal with products)
      if (e.key === 'Enter' || e.key.toLowerCase() === 'v') {
        e.preventDefault();
        const t = paginatedTransactions[selectedIndex];
        if (t) setViewDetailTx(t);
        return;
      }
      // E: Edit (same as Edit button)
      if (e.key.toLowerCase() === 'e') {
        e.preventDefault();
        const t = paginatedTransactions[selectedIndex];
        if (t && onEditSale) onEditSale(t.originalData);
        return;
      }
      // Del: Delete (same as Delete button)
      if (e.key === 'Delete' && canDelete) {
        e.preventDefault();
        const t = paginatedTransactions[selectedIndex];
        if (t) handleDelete(t);
        return;
      }
      // R or P: Reprint (same as Reprint button)
      if (e.key.toLowerCase() === 'r' || e.key.toLowerCase() === 'p') {
        e.preventDefault();
        const t = paginatedTransactions[selectedIndex];
        if (t) handleReprint(t);
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [isOpen, paginatedTransactions, selectedIndex, viewDetailTx, onClose, canDelete, handleDelete, handleReprint]);

  // Reprint popup: Enter = print, Esc = close
  useEffect(() => {
    if (!showReceipt) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowReceipt(false);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        receiptPrinterRef.current?.print?.();
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [showReceipt]);

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" style={{
      position: 'fixed',
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      backgroundColor: 'rgba(0,0,0,0.5)',
      zIndex: 2000,
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center'
    }} onClick={onClose}>
      <div className="modal-content" style={{
        backgroundColor: 'var(--bg-card)',
        color: 'var(--text-main)',
        borderRadius: '12px',
        boxShadow: 'var(--shadow-lg)',
        width: '96%',
        maxWidth: '1400px',
        maxHeight: '92vh',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column'
      }} onClick={(e) => e.stopPropagation()}>
        
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--border-light)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '600' }}>
            {t('history.title')}
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-muted)', fontSize: 12, flexWrap: 'wrap' }}>
            <span><kbd style={{ padding: '2px 6px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>↑</kbd><kbd style={{ padding: '2px 6px', marginLeft: 1, border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>↓</kbd> {t('history.selectRow')}</span>
            <span><kbd style={{ padding: '2px 6px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>V</kbd>/<kbd style={{ padding: '2px 6px', marginLeft: 1, border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>Enter</kbd> {t('history.view')}</span>
            <span><kbd style={{ padding: '2px 6px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>E</kbd> {t('history.edit')}</span>
            <span><kbd style={{ padding: '2px 6px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>R</kbd>/<kbd style={{ padding: '2px 6px', marginLeft: 1, border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>P</kbd> {t('history.reprint')}</span>
            <span><kbd style={{ padding: '2px 6px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>Del</kbd> {t('history.delete')}</span>
            <span><kbd style={{ padding: '2px 6px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>Esc</kbd> {t('history.close')}</span>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              padding: '0'
            }}
          >
            ×
          </button>
        </div>

        {/* Search */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-light)' }}>
          <input
            type="text"
            placeholder={t('history.searchPlaceholder')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid var(--border-light)',
              borderRadius: '4px',
              fontSize: '14px',
              background: 'var(--bg-card)',
              color: 'var(--text-main)'
            }}
          />
        </div>

        {/* Loading */}
        {loading && (
          <div style={{
            padding: '40px',
            textAlign: 'center',
            color: 'var(--text-muted)'
          }}>
            {t('history.loading')}
          </div>
        )}

        {/* Transactions List */}
        {!loading && (
          <div ref={tableBodyRef} style={{
            flex: 1,
            overflowY: 'auto',
            minHeight: '300px'
          }}>
            {filteredTransactions.length === 0 ? (
              <div style={{
                padding: '40px',
                textAlign: 'center',
                color: 'var(--text-muted)'
              }}>
                {t('history.noTransactions')}
              </div>
            ) : (
              <table style={{
                width: '100%',
                borderCollapse: 'collapse'
              }}>
                <thead>
                  <tr style={{ backgroundColor: 'var(--secondary)' }}>
                    <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>{t('history.table.id')}</th>
                    <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>{t('history.table.type')}</th>
                    <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>Sales type</th>
                    <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>{t('history.table.date')}</th>
                    <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>{t('history.table.cashier')}</th>
                    <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>{t('customers.phone') || 'Phone'}</th>
                    <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>Vehicle</th>
                    <th style={{ padding: '12px', textAlign: 'right', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>{t('history.table.amount')}</th>
                    <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>{t('history.table.payment')}</th>
                    <th style={{ padding: '12px', textAlign: 'left', borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>{t('history.table.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedTransactions.map((transaction, idx) => (
                    <tr
                      key={transaction.id}
                      ref={idx === selectedIndex ? selectedRowRef : null}
                      data-row-index={idx}
                      tabIndex={idx === selectedIndex ? 0 : -1}
                      onClick={() => setSelectedIndex(idx)}
                      style={{
                        borderBottom: '1px solid var(--border-light)',
                        backgroundColor: idx === selectedIndex
                          ? 'var(--primary-subtle)'
                          : (String(transaction.saleType || '').toLowerCase() === 'quotation'
                              ? 'rgba(168, 85, 247, 0.10)'
                              : (transaction.type === 'DUMMY' ? 'rgba(14, 165, 233, 0.10)' : 'transparent')),
                        borderLeft: idx === selectedIndex
                          ? '4px solid var(--primary)'
                          : (String(transaction.saleType || '').toLowerCase() === 'quotation'
                              ? '4px solid #a855f7'
                              : (transaction.type === 'DUMMY' ? '4px solid #0ea5e9' : '4px solid transparent')),
                        cursor: 'pointer',
                        outline: 'none'
                      }}
                    >
                      <td style={{ padding: '12px' }}>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {transaction.transactionId}
                        </div>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span style={{
                          padding: '4px 8px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '500',
                          backgroundColor: transaction.type === 'LIVE' ? 'var(--primary-subtle)' : 'var(--primary-subtle)',
                          color: transaction.type === 'LIVE' ? 'var(--success)' : 'var(--warning)'
                        }}>
                          {transaction.type}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span style={{
                          padding: '4px 8px',
                          borderRadius: '4px',
                          fontSize: '12px',
                          fontWeight: '700',
                          backgroundColor: 'var(--secondary)',
                          border: '1px solid var(--border-light)'
                        }}>
                          {transaction.saleType || 'SALE'}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ fontSize: '14px' }}>
                          {new Date(transaction.date).toLocaleDateString()}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {new Date(transaction.date).toLocaleTimeString()}
                        </div>
                      </td>
                      <td style={{ padding: '12px' }}>{transaction.cashier}</td>
                      <td style={{ padding: '12px', fontSize: '13px', color: 'var(--text-muted)' }}>{transaction.customerPhone || '—'}</td>
                      <td style={{ padding: '12px', fontSize: '13px', fontWeight: 600 }}>{transaction.vehicleNumber || '—'}</td>
                      <td style={{ padding: '12px', textAlign: 'right', fontWeight: '500' }}>
                        {formatCurrency(transaction.amount, settings.currency)}
                      </td>
                      <td style={{ padding: '12px' }}>
                        <span style={{
                          textTransform: 'capitalize',
                          fontSize: '14px'
                        }}>
                          {transaction.paymentMethod}
                        </span>
                      </td>
                      <td style={{ padding: '12px' }}>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <button
                            onClick={() => setViewDetailTx(transaction)}
                            style={{
                              padding: '6px 10px',
                              backgroundColor: 'var(--primary)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '12px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            <span>{t('history.view')}</span>
                            <kbd style={{ fontSize: 10, padding: '1px 5px', border: '1px solid rgba(255,255,255,0.4)', borderRadius: 4, background: 'rgba(255,255,255,0.2)', color: '#fff' }}>V</kbd>
                          </button>
                          <button
                            onClick={() => onEditSale && onEditSale(transaction.originalData)}
                            style={{
                              padding: '6px 10px',
                              backgroundColor: 'var(--success)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '12px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            <span>{t('history.edit')}</span>
                            <kbd style={{ fontSize: 10, padding: '1px 5px', border: '1px solid rgba(255,255,255,0.4)', borderRadius: 4, background: 'rgba(255,255,255,0.2)', color: '#fff' }}>E</kbd>
                          </button>
                          <button
                            onClick={() => handleReprint(transaction)}
                            style={{
                              padding: '6px 10px',
                              backgroundColor: 'var(--text-muted)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '12px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            <span>{t('history.reprint')}</span>
                            <kbd style={{ fontSize: 10, padding: '1px 5px', border: '1px solid rgba(255,255,255,0.4)', borderRadius: 4, background: 'rgba(255,255,255,0.2)', color: '#fff' }}>R</kbd>/<kbd style={{ fontSize: 10, padding: '1px 5px', border: '1px solid rgba(255,255,255,0.4)', borderRadius: 4, background: 'rgba(255,255,255,0.2)', color: '#fff' }}>P</kbd>
                          </button>
                          {canDelete && (
                          <button
                            onClick={() => handleDelete(transaction)}
                            disabled={deletingId === transaction.id}
                            style={{
                              padding: '6px 10px',
                              backgroundColor: 'var(--danger)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '6px',
                              cursor: deletingId === transaction.id ? 'not-allowed' : 'pointer',
                              opacity: deletingId === transaction.id ? 0.6 : 1,
                              fontSize: '12px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6
                            }}
                          >
                            <span>{t('history.delete')}</span>
                            <kbd style={{ fontSize: 10, padding: '1px 5px', border: '1px solid rgba(255,255,255,0.4)', borderRadius: 4, background: 'rgba(255,255,255,0.2)', color: '#fff' }}>Del</kbd>
                          </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* Footer */}
        <div style={{
          padding: '16px 20px',
          borderTop: '1px solid var(--border-light)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
              {t('history.page')} {currentPage} / {totalPages}
            </div>
            <button
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
              style={{
                padding: '8px 12px',
                backgroundColor: currentPage === 1 ? 'var(--secondary)' : 'var(--text-muted)',
                color: currentPage === 1 ? 'var(--text-muted)' : '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                fontSize: '14px'
              }}
            >
              {t('history.previous')}
            </button>
            <button
              onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage >= totalPages}
              style={{
                padding: '8px 12px',
                backgroundColor: currentPage >= totalPages ? 'var(--secondary)' : 'var(--text-muted)',
                color: currentPage >= totalPages ? 'var(--text-muted)' : '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                fontSize: '14px'
              }}
            >
              {t('history.next')}
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {t('history.showing')} {startIndex + 1}-{Math.min(endIndex, filteredTransactions.length)} {t('history.of')} {filteredTransactions.length}
            </div>
            <button
              onClick={fetchTransactions}
              disabled={loading}
              style={{
                padding: '8px 16px',
                backgroundColor: 'var(--success)',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: loading ? 'not-allowed' : 'pointer',
                fontSize: '14px'
              }}
            >
              {loading ? t('history.refreshing') : t('history.refresh')}
            </button>
          </div>
        </div>
      </div>

      {/* View detail modal – transaction info + products (LIVE & DUMMY) */}
      {viewDetailTx && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 2050, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 20 }} onClick={() => setViewDetailTx(null)}>
          <div style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', borderRadius: '8px', maxWidth: 560, width: '100%', maxHeight: '90vh', overflow: 'auto', boxShadow: 'var(--shadow-lg)' }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.25rem' }}>{t('history.view')} – {viewDetailTx.transactionId}</h3>
              <button onClick={() => setViewDetailTx(null)} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: 'var(--text-muted)' }}>×</button>
            </div>
            <div style={{ padding: '1.25rem 1.5rem' }}>
              <div style={{ display: 'grid', gap: '0.5rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-muted)' }}>Type</span><span style={{ fontWeight: 600 }}>{viewDetailTx.type}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-muted)' }}>Date</span><span>{new Date(viewDetailTx.date).toLocaleString()}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-muted)' }}>Cashier</span><span>{viewDetailTx.cashier}</span></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--text-muted)' }}>Amount</span><span style={{ fontWeight: 700 }}>{formatCurrency(viewDetailTx.amount, settings.currency)}</span></div>
              </div>
              <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.95rem', color: 'var(--text-main)' }}>{t('transactionReport.productsSold') || 'Products in this transaction'}</h4>
              {viewDetailLoading ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{t('common.loading')}</p>
              ) : viewDetailItems && viewDetailItems.length > 0 ? (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-light)', color: 'var(--text-muted)' }}>
                        <th style={{ textAlign: 'left', padding: '6px 8px', fontWeight: 600 }}>{t('transactionReport.product') || 'Product'}</th>
                        <th style={{ textAlign: 'right', padding: '6px 8px', fontWeight: 600 }}>Qty</th>
                        <th style={{ textAlign: 'right', padding: '6px 8px', fontWeight: 600 }}>{t('transactionReport.unitPrice') || 'Unit price'}</th>
                        <th style={{ textAlign: 'right', padding: '6px 8px', fontWeight: 600 }}>{t('transactionReport.lineTotal') || 'Total'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewDetailItems.map((item, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-light)' }}>
                          <td style={{ padding: '6px 8px' }}>{item.name}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{item.quantity}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>{formatCurrency(item.unitPrice, settings.currency)}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600 }}>{formatCurrency(item.totalPrice, settings.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{t('transactionReport.noItems') || 'No line items.'}</p>
              )}
            </div>
            <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <kbd style={{ padding: '2px 5px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)', fontSize: '11px' }}>Esc</kbd>
                  <span>{t('history.close')}</span>
                </span>
                {onEditSale && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <kbd style={{ padding: '2px 5px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)', fontSize: '11px' }}>E</kbd>
                    <span>{t('history.edit')}</span>
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => setViewDetailTx(null)} style={{ padding: '8px 16px', backgroundColor: 'var(--secondary)', color: 'var(--text-main)', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 500 }}>{t('detail.close') || 'Close'}</button>
                {onEditSale && (
                  <button onClick={() => { onEditSale(viewDetailTx.originalData); setViewDetailTx(null); }} style={{ padding: '8px 16px', backgroundColor: 'var(--success)', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 500 }}>{t('history.edit')}</button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showReceipt && receiptData && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 2100, display: 'flex', justifyContent: 'center', alignItems: 'center' }} onClick={() => setShowReceipt(false)}>
          <div className="receipt-modal" style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', padding: '20px', borderRadius: '8px', maxWidth: '400px', width: '90%' }} onClick={e => e.stopPropagation()}>
            <ReceiptPrinter
              ref={receiptPrinterRef}
              saleData={receiptData}
              businessInfo={{ name: settings.storeName, address: settings.storeAddress, phone: settings.storePhone }}
              currency={settings.currency}
              isPrinting={isPrinting}
              onPrintComplete={() => { setIsPrinting(false); setShowReceipt(false); }}
            />
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px', textAlign: 'center' }}>
              <kbd style={{ padding: '2px 5px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>Enter</kbd> {t('history.reprint')} &nbsp; <kbd style={{ padding: '2px 5px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>Esc</kbd> {t('history.close')}
            </div>
            <button onClick={() => setShowReceipt(false)} style={{ width: '100%', padding: '8px', marginTop: '10px', background: 'var(--secondary)', color: 'var(--text-main)', border: 'none', borderRadius: 6, cursor: 'pointer' }}>{t('history.closeButton')}</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SalesTransactionHistory;
