import React, { useState, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { get, post } from '../utils/api';

const NAV_ROUTES = [
  { path: '/sales', name: 'Sales (POS)', shortcut: 'Alt+S' },
  { path: '/products', name: 'Product Management', shortcut: 'Alt+P' },
  { path: '/stock-management', name: 'Stock Management', shortcut: 'Alt+W' },
  { path: '/dashboard', name: 'Dashboard', shortcut: 'Alt+D' },
  { path: '/transaction-report', name: 'Transaction Report', shortcut: 'Alt+R' },
  { path: '/settings', name: 'Settings', shortcut: 'Alt+E' },
];

const FILTER_BY_SCREEN = [
  { screen: 'Transaction Report', fields: ['Search', 'Type (All / Sales / Returns / GRN)', 'Date range (Start date, End date)', 'Filter button'] },
  { screen: 'Transaction Dashboard', fields: ['Search', 'Type', 'Date range', 'Filter'] },
  { screen: 'Sales Transaction History', fields: ['Search by Transaction ID or Cashier'] },
  { screen: 'Products / Categories', fields: ['Search', 'Category filter', 'Active filter'] },
  { screen: 'Customers', fields: ['Search', 'Sort (name, phone, email)'] },
  { screen: 'GRN / Stock', fields: ['Supplier', 'Status', 'Date range', 'GRN number'] },
];

const TESTS = [
  { id: 'products', label: 'Products (active)', api: () => get('/products?active=true') },
  { id: 'categories', label: 'Categories', api: () => get('/categories') },
  { id: 'customers', label: 'Customers', api: () => get('/customers') },
  { id: 'customersNames', label: 'Customer names (suggestions)', api: () => get('/customers/names') },
  { id: 'settings', label: 'Settings', api: () => get('/settings') },
  { id: 'transactions', label: 'Transactions', api: () => get(`/transactions?startDate=${new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}&endDate=${new Date().toISOString().split('T')[0]}&type=all`) },
  { id: 'sales', label: 'Sales list', api: () => get('/sales?limit=10') },
  { id: 'warehouses', label: 'Warehouses', api: () => get('/warehouses') },
  { id: 'suppliers', label: 'Suppliers', api: () => get('/suppliers') },
];

const POSSystemTest = () => {
  const { t } = useTranslation();
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState([]);
  const [testDataLoaded, setTestDataLoaded] = useState(false);

  const runFullTest = useCallback(async () => {
    setRunning(true);
    setResults([]);
    const out = [];
    for (const test of TESTS) {
      try {
        const res = await test.api();
        const ok = res && (res.success === true || (res.success !== false && res.data !== undefined));
        out.push({ id: test.id, label: test.label, ok, message: ok ? 'OK' : (res?.message || 'Fail') });
      } catch (e) {
        out.push({ id: test.id, label: test.label, ok: false, message: e?.message || 'Error' });
      }
    }
    setResults(out);
    setRunning(false);
  }, []);

  const loadTestData = useCallback(async () => {
    setRunning(true);
    const errors = [];
    try {
      const custRes = await get('/customers');
      const hasCustomers = custRes?.success && Array.isArray(custRes.data) && custRes.data.length > 0;
      if (!hasCustomers) {
        const createRes = await post('/customers', { name: 'Test Customer POS', phone: '0111234567', address: 'Test Address' });
        if (!createRes?.success) errors.push('Create test customer: ' + (createRes?.message || 'Failed'));
      }
      const prodRes = await get('/products?active=true');
      const hasProducts = prodRes?.success && Array.isArray(prodRes.data) && prodRes.data.length > 0;
      if (!hasProducts) errors.push('No products – add at least one product in Product Management');
      setTestDataLoaded(true);
      if (errors.length) alert('Test data check:\n' + errors.join('\n'));
      else await runFullTest();
    } catch (e) {
      errors.push(e?.message || 'Error');
      alert('Test data / run failed: ' + errors.join(', '));
    }
    setRunning(false);
  }, [runFullTest]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        if (!running) runFullTest();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [running, runFullTest]);

  return (
    <div className="settings-section animate-fade-in" style={{ maxWidth: '900px' }}>
      <h3 style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>POS System Test</h3>
      <p style={{ margin: '0 0 1.5rem 0', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
        Run full API checks and verify shortcuts & filter fields. Use <kbd style={{ padding: '2px 6px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>Ctrl+Shift+T</kbd> to run test from anywhere.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '2rem' }}>
        <button
          type="button"
          onClick={loadTestData}
          disabled={running}
          style={{ padding: '0.75rem 1.25rem', backgroundColor: 'var(--primary)', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', fontWeight: 600, cursor: running ? 'not-allowed' : 'pointer' }}
        >
          {running ? 'Running…' : 'Load test data & run test'}
        </button>
        <button
          type="button"
          onClick={runFullTest}
          disabled={running}
          style={{ padding: '0.75rem 1.25rem', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', fontWeight: 600, cursor: running ? 'not-allowed' : 'pointer' }}
        >
          Run full test only <kbd style={{ marginLeft: 6, padding: '2px 5px', fontSize: 10, border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)' }}>Ctrl+Shift+T</kbd>
        </button>
      </div>

      {results.length > 0 && (
        <div style={{ marginBottom: '2rem', padding: '1rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
          <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '1rem' }}>Test results</h4>
          <ul style={{ margin: 0, paddingLeft: '1.25rem', listStyle: 'none' }}>
            {results.map(r => (
              <li key={r.id} style={{ marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 20, height: 20, borderRadius: '50%', backgroundColor: r.ok ? 'var(--success)' : 'var(--danger)', flexShrink: 0 }} title={r.ok ? 'Pass' : 'Fail'} />
                <span style={{ fontWeight: 600 }}>{r.label}</span>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{r.message}</span>
              </li>
            ))}
          </ul>
          <p style={{ margin: '0.75rem 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {results.filter(r => r.ok).length} / {results.length} passed. Fix any failed APIs (e.g. DB connection, auth) then run again.
          </p>
        </div>
      )}

      <div style={{ marginBottom: '2rem', padding: '1rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
        <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '1rem' }}>Shortcuts & screen names</h4>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-light)' }}>
              <th style={{ textAlign: 'left', padding: '8px 12px', color: 'var(--text-muted)', fontWeight: 600 }}>Screen name</th>
              <th style={{ textAlign: 'left', padding: '8px 12px', color: 'var(--text-muted)', fontWeight: 600 }}>Shortcut</th>
            </tr>
          </thead>
          <tbody>
            {NAV_ROUTES.map(r => (
              <tr key={r.path} style={{ borderBottom: '1px solid var(--border-light)' }}>
                <td style={{ padding: '8px 12px', fontWeight: 600 }}>{r.name}</td>
                <td style={{ padding: '8px 12px' }}><kbd style={{ padding: '2px 6px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontSize: '0.8rem' }}>{r.shortcut}</kbd></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ margin: '0.75rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>Main tabs: Alt+S Alt+P Alt+W Alt+D Alt+R Alt+E. F2 Search, F8 Add new, F10 Save, Esc Close.</p>
      </div>

      <div style={{ padding: '1rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
        <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '1rem' }}>Filter fields by screen</h4>
        <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Use these to confirm all filter/filtration options are visible and working on each screen.</p>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-light)' }}>
              <th style={{ textAlign: 'left', padding: '8px 12px', color: 'var(--text-muted)', fontWeight: 600 }}>Screen</th>
              <th style={{ textAlign: 'left', padding: '8px 12px', color: 'var(--text-muted)', fontWeight: 600 }}>Filter / search fields</th>
            </tr>
          </thead>
          <tbody>
            {FILTER_BY_SCREEN.map((row, i) => (
              <tr key={i} style={{ borderBottom: '1px solid var(--border-light)' }}>
                <td style={{ padding: '8px 12px', fontWeight: 600 }}>{row.screen}</td>
                <td style={{ padding: '8px 12px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>{row.fields.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default POSSystemTest;
