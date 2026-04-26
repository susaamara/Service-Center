import React, { useState, useEffect, useMemo, useRef } from 'react';
import { get, post } from '../utils/api';
import GlassCard from './common/GlassCard';
import { formatCurrency } from '../utils/currency';
import { isDeferredPaymentMethod } from '../utils/paymentMethods';
import { getTransactionCompleteId, isPendingSaleOrDummyComplete } from '../utils/transactionRow';
import { useTranslation } from 'react-i18next';

const TransactionDashboard = () => {
    const { t } = useTranslation();
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [summary, setSummary] = useState({
        totalSales: 0,
        totalReturns: 0,
        totalGRN: 0,
        totalDummy: 0,
        countSales: 0,
        countReturns: 0,
        countGRN: 0,
        countDummy: 0
    });
    const [error, setError] = useState(null);
    const [selectedForComplete, setSelectedForComplete] = useState(new Set());
    const [showCompleteModal, setShowCompleteModal] = useState(false);
    const [completing, setCompleting] = useState(false);
    const [completeForm, setCompleteForm] = useState({
        chequeNumber: '',
        completedAt: new Date().toISOString().split('T')[0],
        comment: ''
    });
    const selectAllHeaderRef = useRef(null);

    // Filters
    const [filters, setFilters] = useState({
        startDate: new Date().toISOString().split('T')[0], // Default to today
        endDate: new Date().toISOString().split('T')[0],
        type: 'all',
        status: 'all',
        paymentMethod: 'all',
        search: ''
    });

    const defaultSummary = { totalSales: 0, totalReturns: 0, totalGRN: 0, totalDummy: 0, countSales: 0, countReturns: 0, countGRN: 0, countDummy: 0 };
    const fetchTransactions = async () => {
        try {
            setLoading(true);
            setError(null);
            const queryParams = new URLSearchParams(filters).toString();
            const response = await get(`/transactions?${queryParams}`);

            if (response && response.success) {
                setTransactions(Array.isArray(response.data) ? response.data : []);
                setSummary(response.summary && typeof response.summary === 'object' ? response.summary : defaultSummary);
            } else {
                setError(response?.message || 'Failed to load transactions');
                setTransactions([]);
                setSummary(defaultSummary);
            }
        } catch (err) {
            console.error('Error fetching transactions:', err);
            setError(err?.message || 'Failed to load transactions');
            setTransactions([]);
            setSummary(defaultSummary);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const pendingInList = useMemo(
        () => transactions.filter(isPendingSaleOrDummyComplete),
        [transactions]
    );
    const pendingIdsList = useMemo(
        () => pendingInList.map(tx => getTransactionCompleteId(tx)).filter((n) => n != null),
        [pendingInList]
    );
    const allPendingSelected = pendingIdsList.length > 0 && pendingIdsList.every((id) => selectedForComplete.has(id));
    const somePendingSelected = pendingIdsList.some((id) => selectedForComplete.has(id));

    useEffect(() => {
        if (!selectAllHeaderRef.current || pendingIdsList.length === 0) return;
        selectAllHeaderRef.current.checked = allPendingSelected;
        selectAllHeaderRef.current.indeterminate = somePendingSelected && !allPendingSelected;
    }, [allPendingSelected, somePendingSelected, pendingIdsList.length]);

    const toggleSelectForComplete = (numericId, checked) => {
        if (numericId == null) return;
        setSelectedForComplete((prev) => {
            const next = new Set(prev);
            if (checked) next.add(numericId);
            else next.delete(numericId);
            return next;
        });
    };

    const selectAllPendingToggle = () => {
        if (allPendingSelected) {
            setSelectedForComplete((prev) => {
                const next = new Set(prev);
                pendingIdsList.forEach((id) => next.delete(id));
                return next;
            });
        } else {
            setSelectedForComplete((prev) => {
                const next = new Set(prev);
                pendingIdsList.forEach((id) => next.add(id));
                return next;
            });
        }
    };

    const openCompleteModal = (ids) => {
        setSelectedForComplete(new Set(ids));
        setCompleteForm({
            chequeNumber: '',
            completedAt: new Date().toISOString().split('T')[0],
            comment: ''
        });
        setShowCompleteModal(true);
    };

    const completeSelectionBreakdown = useMemo(() => {
        const ids = Array.from(selectedForComplete);
        let sales = 0;
        let dummies = 0;
        ids.forEach((id) => {
            const tx = transactions.find((t) => getTransactionCompleteId(t) === id);
            if (!tx) return;
            if (tx.type === 'SALE') sales += 1;
            if (tx.type === 'DUMMY') dummies += 1;
        });
        return { sales, dummies };
    }, [selectedForComplete, transactions]);

    const handleCompleteSubmit = async (e) => {
        e.preventDefault();
        const ids = Array.from(selectedForComplete);
        if (ids.length === 0) return;
        const saleIds = ids.filter((id) =>
            transactions.some((t) => getTransactionCompleteId(t) === id && t.type === 'SALE')
        );
        const dummyIds = ids.filter((id) =>
            transactions.some((t) => getTransactionCompleteId(t) === id && t.type === 'DUMMY')
        );
        if (saleIds.length === 0 && dummyIds.length === 0) return;
        const bodyCommon = {
            chequeNumber: completeForm.chequeNumber.trim() || undefined,
            completedAt: completeForm.completedAt || new Date().toISOString().split('T')[0],
            comment: completeForm.comment.trim() || undefined
        };
        try {
            setCompleting(true);
            if (saleIds.length > 0) {
                const res = await post('/sales/complete', { saleIds, ...bodyCommon });
                if (!res || !res.success) {
                    alert(res?.message || t('messages.saveError') || 'Failed to complete sales');
                    return;
                }
            }
            if (dummyIds.length > 0) {
                const res = await post('/dummy-transactions/complete', { dummyIds, ...bodyCommon });
                if (!res || !res.success) {
                    alert(res?.message || t('messages.saveError') || 'Failed to complete dummy transactions');
                    return;
                }
            }
            setShowCompleteModal(false);
            setSelectedForComplete(new Set());
            fetchTransactions();
        } catch (err) {
            console.error(err);
            alert(err?.message || t('messages.saveError') || 'Failed to complete');
        } finally {
            setCompleting(false);
        }
    };

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFilters(prev => ({ ...prev, [name]: value }));
    };

    const handleSearch = (e) => {
        e.preventDefault();
        fetchTransactions();
    };

    const getTypeColor = (type) => {
        switch (type) {
            case 'SALE': return 'var(--success)';
            case 'RETURN': return 'var(--warning)';
            case 'GRN': return 'var(--primary)';
            case 'DUMMY': return 'var(--info, #0ea5e9)';
            default: return 'var(--text-muted)';
        }
    };

    const exportToExcel = () => {
        if (transactions.length === 0) return;
        const headers = ['Date', 'Time', 'Type', 'Reference', 'Entity', 'Payment', 'Notes', 'Discount', 'Amount', 'Status', 'Settlement'];
        const rows = transactions.map(tx => {
            const settle = [tx.completedAt && new Date(tx.completedAt).toLocaleString(), tx.chequeNumber && `Chq: ${tx.chequeNumber}`].filter(Boolean).join(' | ');
            return [
            new Date(tx.date).toLocaleDateString(),
            new Date(tx.date).toLocaleTimeString(),
            tx.type,
            tx.reference || '',
            tx.entity || '',
            tx.paymentMethod || '',
            (tx.notes || '').replace(/"/g, '""'),
            tx.discountAmount > 0 ? tx.discountAmount : '',
            tx.amount,
            tx.status || '',
            settle
            ];
        });
        const csvContent = [
            headers.join(','),
            ...rows.map(r => r.map(c => `"${String(c)}"`).join(','))
        ].join('\n');
        const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `transactions_${filters.startDate}_to_${filters.endDate}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="animate-fade-in" style={{ paddingBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <h2 style={{ fontSize: '1.75rem', fontWeight: '800', margin: 0, color: 'var(--text-main)' }}>Transaction History</h2>
                <button
                    onClick={fetchTransactions}
                    style={{ padding: '0.6rem 1.2rem', backgroundColor: 'var(--primary)', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', cursor: 'pointer', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                    <svg style={{ width: '18px', height: '18px' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                    Refresh Data
                </button>
            </div>

            {/* Error message */}
            {error && (
                <div style={{ marginBottom: '1.5rem', padding: '1rem', backgroundColor: 'var(--danger)', color: 'white', borderRadius: 'var(--radius-md)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{error}</span>
                    <button onClick={() => setError(null)} style={{ background: 'rgba(255,255,255,0.3)', border: 'none', borderRadius: 4, padding: '4px 8px', cursor: 'pointer', color: 'white' }}>×</button>
                </div>
            )}

            {/* Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
                <GlassCard style={{ padding: '1.5rem', borderLeft: '4px solid var(--success)' }}>
                    <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Total Sales</p>
                    <h3 style={{ margin: 0, fontSize: '1.75rem', fontWeight: '800', color: 'var(--success)' }}>
                        {formatCurrency(summary.totalSales)}
                    </h3>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{summary.countSales} transactions</p>
                </GlassCard>

                <GlassCard style={{ padding: '1.5rem', borderLeft: '4px solid var(--warning)' }}>
                    <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Total Returns</p>
                    <h3 style={{ margin: 0, fontSize: '1.75rem', fontWeight: '800', color: 'var(--warning)' }}>
                        {formatCurrency(summary.totalReturns)}
                    </h3>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{summary.countReturns} transactions</p>
                </GlassCard>

                <GlassCard style={{ padding: '1.5rem', borderLeft: '4px solid var(--primary)' }}>
                    <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Total GRN (Stock In)</p>
                    <h3 style={{ margin: 0, fontSize: '1.75rem', fontWeight: '800', color: 'var(--primary)' }}>
                        {formatCurrency(summary.totalGRN)}
                    </h3>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{summary.countGRN} records</p>
                </GlassCard>

                <GlassCard style={{ padding: '1.5rem', borderLeft: '4px solid var(--info, #0ea5e9)' }}>
                    <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Total Dummy</p>
                    <h3 style={{ margin: 0, fontSize: '1.75rem', fontWeight: '800', color: 'var(--info, #0ea5e9)' }}>
                        {formatCurrency(summary.totalDummy ?? 0)}
                    </h3>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{summary.countDummy ?? 0} records</p>
                </GlassCard>
            </div>

            {/* Filters */}
            <GlassCard style={{ padding: '1.5rem', marginBottom: '2rem' }}>
                <form onSubmit={handleSearch} style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem', alignItems: 'flex-end' }}>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600', fontSize: '0.9rem', color: 'var(--text-main)' }}>Search</label>
                        <input
                            type="text"
                            name="search"
                            value={filters.search}
                            onChange={handleFilterChange}
                            placeholder="Transaction ID, Name, etc."
                            className="modern-input"
                            style={{ padding: '0.6rem 1rem', width: '100%' }}
                        />
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600', fontSize: '0.9rem', color: 'var(--text-main)' }}>Type</label>
                        <select
                            name="type"
                            value={filters.type}
                            onChange={handleFilterChange}
                            className="modern-input"
                            style={{ padding: '0.6rem 1rem', minWidth: '150px' }}
                        >
                            <option value="all">All Transactions</option>
                            <option value="sale">Sales Only</option>
                            <option value="return">Returns Only</option>
                            <option value="grn">GRN (Stock In)</option>
                            <option value="dummy">Manual / Non-inventory</option>
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600', fontSize: '0.9rem', color: 'var(--text-main)' }}>{t('transactionReport.status')}</label>
                        <select
                            name="status"
                            value={filters.status}
                            onChange={handleFilterChange}
                            className="modern-input"
                            style={{ padding: '0.6rem 1rem', minWidth: '130px' }}
                        >
                            <option value="all">{t('transactionReport.allStatus')}</option>
                            <option value="pending">{t('transactionReport.statusPending')}</option>
                            <option value="completed">{t('transactionReport.statusCompleted')}</option>
                            <option value="void">{t('transactionReport.statusVoid')}</option>
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600', fontSize: '0.9rem', color: 'var(--text-main)' }}>{t('transactionReport.payment')}</label>
                        <select
                            name="paymentMethod"
                            value={filters.paymentMethod}
                            onChange={handleFilterChange}
                            className="modern-input"
                            style={{ padding: '0.6rem 1rem', minWidth: '120px' }}
                        >
                            <option value="all">{t('transactionReport.allPayment')}</option>
                            <option value="cash">{t('sales.cash')}</option>
                            <option value="card">{t('sales.card')}</option>
                            <option value="digital">{t('sales.digital')}</option>
                            <option value="cheque">{t('transactionReport.cheque')}</option>
                            <option value="credit">{t('transactionReport.credit')}</option>
                            <option value="debit">{t('transactionReport.debit')}</option>
                        </select>
                    </div>

                    <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600', fontSize: '0.9rem', color: 'var(--text-main)' }}>Date Range</label>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <input
                                type="date"
                                name="startDate"
                                value={filters.startDate}
                                onChange={handleFilterChange}
                                className="modern-input"
                                style={{ padding: '0.6rem' }}
                            />
                            <span style={{ alignSelf: 'center' }}>to</span>
                            <input
                                type="date"
                                name="endDate"
                                value={filters.endDate}
                                onChange={handleFilterChange}
                                className="modern-input"
                                style={{ padding: '0.6rem' }}
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        style={{ padding: '0.6rem 1.5rem', backgroundColor: 'var(--accent-secondary)', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', cursor: 'pointer', fontWeight: '700' }}
                    >
                        Filter
                    </button>
                </form>
            </GlassCard>

            {pendingInList.length > 0 && (
                <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                        {selectedForComplete.size > 0
                            ? `${selectedForComplete.size} selected`
                            : `${pendingInList.length} pending (${t('transactionReport.pendingBannerHint')})`}
                    </span>
                    <button type="button" onClick={selectAllPendingToggle} style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem', border: '1px solid var(--border-light)', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', cursor: 'pointer', fontWeight: 600 }}>
                        {allPendingSelected ? t('transactionReport.deselectAllPending') || 'Deselect all pending' : `${t('transactionReport.selectAllPending') || 'Select all pending'} (${pendingInList.length})`}
                    </button>
                    {selectedForComplete.size > 0 && (
                        <button type="button" onClick={() => setSelectedForComplete(new Set())} style={{ padding: '0.4rem 0.75rem', fontSize: '0.85rem', border: '1px solid var(--border-light)', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}>
                            {t('transactionReport.clearSelection') || 'Clear selection'}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => openCompleteModal(selectedForComplete.size > 0 ? Array.from(selectedForComplete) : pendingIdsList)}
                        disabled={selectedForComplete.size === 0 && pendingIdsList.length === 0}
                        style={{ padding: '0.5rem 1rem', backgroundColor: (selectedForComplete.size > 0 || pendingIdsList.length > 0) ? 'var(--success)' : 'var(--text-muted)', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', cursor: (selectedForComplete.size > 0 || pendingIdsList.length > 0) ? 'pointer' : 'not-allowed', fontWeight: 600 }}
                    >
                        {selectedForComplete.size > 0
                            ? t('transactionReport.completeSelected', { count: selectedForComplete.size })
                            : t('transactionReport.completeAllPending')}
                    </button>
                </div>
            )}

            {/* Table */}
            <GlassCard style={{ padding: '0', overflow: 'hidden' }}>
                {loading ? (
                    <div style={{ padding: '3rem', textAlign: 'center' }}>
                        <div style={{ width: '40px', height: '40px', border: '4px solid var(--border-light)', borderTop: '4px solid var(--primary)', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 1rem' }}></div>
                        <p style={{ color: 'var(--text-muted)' }}>Loading records...</p>
                    </div>
                ) : transactions.length === 0 ? (
                    <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                        <p>No transactions found matching your criteria</p>
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead style={{ backgroundColor: 'var(--bg-subtle)', borderBottom: '1px solid var(--border-light)' }}>
                                <tr>
                                    {pendingInList.length > 0 && (
                                        <th style={{ padding: '1rem', width: 44, textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>
                                            {pendingIdsList.length > 0 ? (
                                                <input ref={selectAllHeaderRef} type="checkbox" onChange={selectAllPendingToggle} style={{ cursor: 'pointer', width: 16, height: 16 }} title={t('transactionReport.selectToComplete')} />
                                            ) : (
                                                <span style={{ fontSize: '0.75rem' }}>✓</span>
                                            )}
                                        </th>
                                    )}
                                    <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>DATE & TIME</th>
                                    <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>TYPE</th>
                                    <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>REFERENCE</th>
                                    <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>ENTITY (USER/SUPPLIER)</th>
                                    <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>PAYMENT</th>
                                    <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>{t('transactionReport.notes')}</th>
                                    <th style={{ padding: '1rem', textAlign: 'right', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>DISCOUNT</th>
                                    <th style={{ padding: '1rem', textAlign: 'right', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>AMOUNT</th>
                                    <th style={{ padding: '1rem', textAlign: 'center', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>{t('transactionReport.status')}</th>
                                    <th style={{ padding: '1rem', textAlign: 'left', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>{t('transactionReport.settlement')}</th>
                                    <th style={{ padding: '1rem', textAlign: 'right', fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: '700' }}>{t('transactionReport.actions')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {transactions.map((tx) => (
                                    <tr key={`${tx.type}-${tx.id}-${tx.reference || ''}`} style={{ borderBottom: '1px solid var(--border-light)', hover: { backgroundColor: 'var(--bg-subtle)' } }}>
                                        {pendingInList.length > 0 && (
                                            <td style={{ padding: '1rem', textAlign: 'center' }}>
                                                {isPendingSaleOrDummyComplete(tx) && getTransactionCompleteId(tx) != null ? (
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedForComplete.has(getTransactionCompleteId(tx))}
                                                        onChange={(e) => toggleSelectForComplete(getTransactionCompleteId(tx), e.target.checked)}
                                                        title={t('transactionReport.selectToComplete')}
                                                    />
                                                ) : (
                                                    <span style={{ color: 'var(--text-muted)' }}>–</span>
                                                )}
                                            </td>
                                        )}
                                        <td style={{ padding: '1rem', fontSize: '0.9rem' }}>
                                            <div style={{ fontWeight: '600', color: 'var(--text-main)' }}>{new Date(tx.date).toLocaleDateString()}</div>
                                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{new Date(tx.date).toLocaleTimeString()}</div>
                                        </td>
                                        <td style={{ padding: '1rem' }}>
                                            <span style={{
                                                padding: '0.25rem 0.6rem',
                                                borderRadius: 'var(--radius-sm)',
                                                fontSize: '0.75rem',
                                                fontWeight: '800',
                                                backgroundColor: 'var(--bg-main)',
                                                border: `1px solid ${getTypeColor(tx.type)}`,
                                                color: getTypeColor(tx.type)
                                            }}>
                                                {tx.type}
                                            </span>
                                        </td>
                                        <td style={{ padding: '1rem', fontSize: '0.9rem', fontFamily: 'monospace', fontWeight: '600' }}>
                                            {tx.reference}
                                        </td>
                                        <td style={{ padding: '1rem', fontSize: '0.9rem' }}>
                                            {tx.entity}
                                        </td>
                                        <td style={{ padding: '1rem', fontSize: '0.85rem' }}>
                                            <span style={{ textTransform: 'capitalize', display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                                {tx.paymentMethod}
                                                {isDeferredPaymentMethod(tx.paymentMethod) && (
                                                    <span style={{ fontSize: '0.65rem', fontWeight: 800, textTransform: 'uppercase', padding: '2px 6px', borderRadius: 4, background: 'rgba(234, 179, 8, 0.2)', color: '#ca8a04', border: '1px solid #ca8a04' }}>{t('transactionReport.deferred')}</span>
                                                )}
                                            </span>
                                        </td>
                                        <td style={{ padding: '1rem', fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={tx.notes}>
                                            {tx.notes || '-'}
                                        </td>
                                        <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '600', color: 'var(--danger)', fontSize: '0.9rem' }}>
                                            {tx.discountAmount > 0 ? `-${formatCurrency(tx.discountAmount)}` : '-'}
                                        </td>
                                        <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', fontSize: '1rem', color: 'var(--text-main)' }}>
                                            {formatCurrency(tx.amount)}
                                        </td>
                                        <td style={{ padding: '1rem', textAlign: 'center' }}>
                                            <span style={{
                                                display: 'inline-block',
                                                width: '8px',
                                                height: '8px',
                                                borderRadius: '50%',
                                                backgroundColor: tx.status === 'completed' ? 'var(--success)' : tx.status === 'void' ? 'var(--danger)' : 'var(--warning)',
                                                marginRight: '0.5rem'
                                            }}></span>
                                            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                                                {tx.status}
                                            </span>
                                        </td>
                                        <td style={{ padding: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)', maxWidth: 180 }}>
                                            {tx.completedAt && <div>{new Date(tx.completedAt).toLocaleString()}</div>}
                                            {tx.chequeNumber && <div>Chq: {tx.chequeNumber}</div>}
                                            {!tx.completedAt && !tx.chequeNumber && '—'}
                                        </td>
                                        <td style={{ padding: '1rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                            {isPendingSaleOrDummyComplete(tx) && getTransactionCompleteId(tx) != null && (
                                                <button
                                                    type="button"
                                                    onClick={() => openCompleteModal([getTransactionCompleteId(tx)])}
                                                    style={{ padding: '4px 10px', marginRight: 6, fontSize: '0.75rem', border: 'none', background: 'var(--success)', color: 'white', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}
                                                >
                                                    {t('transactionReport.completeAction') || 'Complete'}
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </GlassCard>

            {showCompleteModal && (
                <div
                    className="modal-overlay"
                    style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 2000, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 20 }}
                    onClick={() => !completing && setShowCompleteModal(false)}
                >
                    <GlassCard style={{ maxWidth: 420, width: '100%' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h3 style={{ margin: 0 }}>{t('transactionReport.completeModalTitle') || 'Complete transaction(s)'}</h3>
                            <button type="button" onClick={() => !completing && setShowCompleteModal(false)} style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: 'var(--text-muted)' }}>×</button>
                        </div>
                        <p style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                            {t('transactionReport.completeModalIntro', { count: selectedForComplete.size })}
                            {(completeSelectionBreakdown.sales > 0 || completeSelectionBreakdown.dummies > 0) && (
                                <span style={{ display: 'block', marginTop: 8 }}>
                                    {completeSelectionBreakdown.sales > 0 && (
                                        <span>{completeSelectionBreakdown.sales} {t('transactionReport.completeModalSales')}</span>
                                    )}
                                    {completeSelectionBreakdown.sales > 0 && completeSelectionBreakdown.dummies > 0 && ' · '}
                                    {completeSelectionBreakdown.dummies > 0 && (
                                        <span>{completeSelectionBreakdown.dummies} {t('transactionReport.completeModalDummy')}</span>
                                    )}
                                </span>
                            )}
                        </p>
                        <form onSubmit={handleCompleteSubmit}>
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: 4, fontSize: '0.85rem', fontWeight: 600 }}>{t('transactionReport.chequeNo') || 'Cheque No'}</label>
                                <input
                                    type="text"
                                    value={completeForm.chequeNumber}
                                    onChange={(e) => setCompleteForm((prev) => ({ ...prev, chequeNumber: e.target.value }))}
                                    placeholder={t('common.optional') || 'Optional'}
                                    className="modern-input"
                                    style={{ padding: '0.5rem 0.75rem', width: '100%' }}
                                />
                            </div>
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: 4, fontSize: '0.85rem', fontWeight: 600 }}>{t('transactionReport.completeDate') || 'Complete date'}</label>
                                <input
                                    type="date"
                                    value={completeForm.completedAt}
                                    onChange={(e) => setCompleteForm((prev) => ({ ...prev, completedAt: e.target.value }))}
                                    className="modern-input"
                                    style={{ padding: '0.5rem 0.75rem', width: '100%' }}
                                />
                            </div>
                            <div style={{ marginBottom: '1rem' }}>
                                <label style={{ display: 'block', marginBottom: 4, fontSize: '0.85rem', fontWeight: 600 }}>{t('transactionReport.comment') || 'Comment'}</label>
                                <textarea
                                    value={completeForm.comment}
                                    onChange={(e) => setCompleteForm((prev) => ({ ...prev, comment: e.target.value }))}
                                    placeholder={t('common.optional') || 'Optional'}
                                    rows={3}
                                    className="modern-input"
                                    style={{ padding: '0.5rem 0.75rem', width: '100%', resize: 'vertical' }}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                                <button type="button" onClick={() => !completing && setShowCompleteModal(false)} style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-light)', background: 'var(--bg-card)', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}>{t('common.cancel')}</button>
                                <button type="submit" disabled={completing} style={{ padding: '0.5rem 1.25rem', backgroundColor: 'var(--success)', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', cursor: completing ? 'not-allowed' : 'pointer', fontWeight: 600 }}>
                                    {completing ? t('common.saving') || 'Saving...' : t('transactionReport.completeAction') || 'Complete'}
                                </button>
                            </div>
                        </form>
                    </GlassCard>
                </div>
            )}
        </div>
    );
};

export default TransactionDashboard;
