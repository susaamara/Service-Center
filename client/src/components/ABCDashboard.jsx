import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { get } from '../utils/api';
import GlassCard from './common/GlassCard';
import { formatCurrency } from '../utils/currency';
import { useTranslation } from 'react-i18next';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const DASHBOARD_TAB_IDS = ['overview', 'sales'];

const ABCDashboard = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(() => (tabFromUrl && DASHBOARD_TAB_IDS.includes(tabFromUrl) ? tabFromUrl : 'overview'));
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const data = dashboardData || {};
  const summary = data.summary || {};
  const topProducts = data.topProducts || [];

  // Build 7-day chart data: fill missing days with 0 so chart always has 7 points
  // Must be defined before early returns to keep hook order stable.
  const weekChartData = useMemo(() => {
    const weeklySales = Array.isArray(data.weeklySales) ? data.weeklySales : [];
    const days = [];
    const raw = weeklySales.map((w) => {
      const d = w.date instanceof Date ? w.date : (w.date ? new Date(w.date) : null);
      const valid = d && !isNaN(d.getTime());
      return { date: valid ? d : null, total: parseFloat(w.total) || 0 };
    }).filter((w) => w.date);
    const byDate = {};
    raw.forEach((w) => {
      try {
        const key = w.date.toISOString().slice(0, 10);
        byDate[key] = (byDate[key] || 0) + w.total;
      } catch (_) { /* skip bad date */ }
    });
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);
      const key = d.toISOString().slice(0, 10);
      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
      days.push({ name: dayName, sales: byDate[key] || 0, fullDate: key });
    }
    return days;
  }, [data.weeklySales]);

  // Fetch dashboard data
  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        // FAST mode loads minimal KPIs quickly, then LIVE fills charts in the background.
        const fast = await get('/dashboard?mode=FAST');
        if (fast.success) {
          setDashboardData(fast.data);
        } else {
          setError('Failed to load dashboard data');
        }

        // Background hydrate for charts (weekly sales, top products, etc.)
        const live = await get('/dashboard?mode=LIVE');
        if (live.success) {
          setDashboardData((prev) => ({ ...(prev || {}), ...(live.data || {}) }));
        }
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
        setError('Error loading dashboard data');
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const tabs = [
    { id: 'overview', labelKey: 'dashboard.overview', icon: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z' },
    { id: 'sales', labelKey: 'dashboard.salesAnalytics', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
  ];

  useEffect(() => {
    if (tabFromUrl && DASHBOARD_TAB_IDS.includes(tabFromUrl)) setActiveTab(tabFromUrl);
  }, [tabFromUrl]);

  const setTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'overview' ? {} : { tab: tabId }, { replace: true });
  };

  // Alt+1–2 shortcuts for tabs
  useEffect(() => {
    const handleShortcuts = (e) => {
      if (e.altKey) {
        const k = e.key.toLowerCase();
        if (['1','2'].includes(k)) {
          const idx = parseInt(k) - 1;
          if (tabs[idx]) {
            e.preventDefault();
            setTab(tabs[idx].id);
          }
        }
      }
    };
    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', height: 'calc(100vh - 64px)', backgroundColor: 'var(--bg-main)', overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ width: '48px', height: '48px', border: '4px solid var(--border-light)', borderTop: '4px solid var(--primary)', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 1rem' }}></div>
            <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem' }}>Loading ABC Dashboard...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ display: 'flex', height: 'calc(100vh - 64px)', backgroundColor: 'var(--bg-main)', overflow: 'hidden' }}>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', padding: '2rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)', maxWidth: '500px' }}>
            <div style={{ width: '64px', height: '64px', backgroundColor: 'var(--danger-subtle)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
              <svg style={{ width: '32px', height: '32px', color: 'var(--danger)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </div>
            <h3 style={{ color: 'var(--text-main)', margin: '0 0 1rem 0' }}>Error Loading Data</h3>
            <p style={{ color: 'var(--text-muted)', margin: '0 0 1.5rem 0' }}>{error}</p>
            <button
              onClick={() => window.location.reload()}
              style={{ padding: '0.75rem 1.5rem', backgroundColor: 'var(--primary)', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', cursor: 'pointer', fontWeight: '600' }}
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', backgroundColor: 'var(--bg-main)', overflow: 'hidden' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
        <div className="top-tab-bar-wrap">
          <div className="top-tab-bar">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTab(tab.id)}
                className={activeTab === tab.id ? 'active' : ''}
                title={t(tab.labelKey)}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
        </div>
      <div style={{ flex: 1, padding: '2.5rem', overflowY: 'auto', minHeight: 0 }}>
        <div style={{ maxWidth: '1200px' }}>

          {activeTab === 'overview' && (
            <div className="animate-fade-in">
              <div style={{ marginBottom: '2rem' }}>
                <h1 style={{ fontSize: '2.5rem', fontWeight: '800', margin: '0 0 0.5rem 0', background: 'linear-gradient(135deg, var(--primary) 0%, var(--accent-secondary) 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                  Dashboard Overview
                </h1>
                <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '1.1rem' }}>Comprehensive business analytics at a glance</p>
              </div>

              {/* KPI Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem', marginBottom: '2.5rem' }}>
                <GlassCard style={{ padding: '1.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Total Revenue</p>
                      <h2 style={{ margin: 0, fontSize: '2rem', fontWeight: '800', color: 'var(--success)' }}>
                        {formatCurrency(summary.todaySales || 0)}
                      </h2>
                      <p style={{ margin: '0.5rem 0 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        Today's sales
                      </p>
                    </div>
                    <div style={{ width: '48px', height: '48px', backgroundColor: 'var(--success-subtle)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg style={{ width: '24px', height: '24px', color: 'var(--success)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    </div>
                  </div>
                </GlassCard>

                <GlassCard style={{ padding: '1.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Products in Stock</p>
                      <h2 style={{ margin: 0, fontSize: '2rem', fontWeight: '800', color: 'var(--primary)' }}>
                        {summary.totalProducts || 0}
                      </h2>
                      <p style={{ margin: '0.5rem 0 0 0', color: summary.lowStockItems > 0 ? 'var(--warning)' : 'var(--text-muted)', fontSize: '0.85rem' }}>
                        {summary.lowStockItems > 0 ? `${summary.lowStockItems} low stock items` : 'All items well stocked'}
                      </p>
                    </div>
                    <div style={{ width: '48px', height: '48px', backgroundColor: 'var(--primary-subtle)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg style={{ width: '24px', height: '24px', color: 'var(--primary)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
                    </div>
                  </div>
                </GlassCard>

                <GlassCard style={{ padding: '1.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Active Suppliers</p>
                      <h2 style={{ margin: 0, fontSize: '2rem', fontWeight: '800', color: 'var(--accent-secondary)' }}>
                        {summary.totalUsers || 0}
                      </h2>
                      <p style={{ margin: '0.5rem 0 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        Active users
                      </p>
                    </div>
                    <div style={{ width: '48px', height: '48px', backgroundColor: 'var(--accent-secondary-subtle)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <svg style={{ width: '24px', height: '24px', color: 'var(--accent-secondary)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
                    </div>
                  </div>
                </GlassCard>
              </div>

              {/* Charts Section */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
                <GlassCard style={{ padding: '1.5rem' }}>
                  <h3 style={{ margin: '0 0 1.5rem 0', fontSize: '1.25rem', fontWeight: '700' }}>Weekly Sales Trend</h3>
                  <div style={{ height: '300px', width: '100%' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={weekChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.4} />
                            <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: 'var(--text-muted)' }} axisLine={{ stroke: 'var(--border-light)' }} />
                        <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? (v / 1000) + 'k' : v)} />
                        <Tooltip formatter={(value) => [formatCurrency(value), t('dashboard.todaySales') || 'Sales']} contentStyle={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)' }} />
                        <Area type="monotone" dataKey="sales" stroke="var(--primary)" strokeWidth={2} fill="url(#salesGradient)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </GlassCard>

                <GlassCard style={{ padding: '1.5rem' }}>
                  <h3 style={{ margin: '0 0 1.5rem 0', fontSize: '1.25rem', fontWeight: '700' }}>Top Categories</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {(Array.isArray(topProducts) ? topProducts.slice(0, 5) : []).map((product, index) => (
                      <div key={product?.id ?? index} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: `hsl(${index * 60}, 70%, 60%)` }}></div>
                          <span style={{ fontSize: '0.9rem', fontWeight: '500' }}>{product?.name ?? '—'}</span>
                        </div>
                        <span style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)' }}>
                          {formatCurrency(product?.revenue ?? 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                </GlassCard>
              </div>
            </div>
          )}

          {activeTab === 'sales' && (
            <div className="animate-fade-in">
              <h3 style={{ fontSize: '1.5rem', marginBottom: '2rem' }}>Sales Analytics</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
                <GlassCard style={{ padding: '1.5rem' }}>
                  <h4 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: '700' }}>Daily Sales</h4>
                  <p style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--primary)', margin: '0 0 0.5rem 0' }}>
                    {formatCurrency(summary.todaySales || 0)}
                  </p>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
                    Today's sales
                  </p>
                </GlassCard>

                <GlassCard style={{ padding: '1.5rem' }}>
                  <h4 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: '700' }}>Weekly Average</h4>
                  <p style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--success)', margin: '0 0 0.5rem 0' }}>
                    {formatCurrency((summary.todaySales || 0) * 7)}
                  </p>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
                    7-day estimate
                  </p>
                </GlassCard>

                <GlassCard style={{ padding: '1.5rem' }}>
                  <h4 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: '700' }}>Monthly Total</h4>
                  <p style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--accent-secondary)', margin: '0 0 0.5rem 0' }}>
                    {formatCurrency((summary.todaySales || 0) * 30)}
                  </p>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
                    30-day estimate
                  </p>
                </GlassCard>
              </div>
            </div>
          )}

        </div>
      </div>
      </div>
    </div>
  );
};

export default ABCDashboard;