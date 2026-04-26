import React, { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import GlassCard from './common/GlassCard';
import { get } from '../utils/api';
import { useSalesState } from '../context/SalesContext';
import { getPOSKeyboardHandler } from '../utils/keyboardHandler';
import '../styles/antigravity.css';

const DashboardScreen = () => {
  const { settings } = useSettings();
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState({
    summary: { todaySales: 0, totalProducts: 0, totalUsers: 0, lowStockItems: 0 },
    weeklySales: [],
    topProducts: [],
    recentSales: [],
    paymentStats: []
  });

  const { mode, addProduct, cart, clearCart } = useSalesState();
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // WebSocket Connection
  useEffect(() => {
    // Initial Fetch
    const fetchData = async () => {
      try {
        setLoading(true);
        const res = await get(`/dashboard?mode=${mode}`);
        if (res.success) {
          setDashboardData(res.data);
        } else {
          setDashboardData(prev => ({ ...prev, error: res.message || 'Failed to sync with Matrix' }));
        }
      } catch (err) {
        console.error("Dashboard Fetch Error", err);
        setDashboardData(prev => ({ ...prev, error: err.message || 'Fatal Connection Error' }));
      } finally {
        setLoading(false);
      }
    };
    fetchData();

    // Register Alt+H shortcut
    const keyboardHandler = getPOSKeyboardHandler();
    keyboardHandler.registerKey('h', () => setIsHistoryOpen(prev => !prev), {
      condition: (e) => e.altKey,
      description: 'Toggle Transaction History'
    });

    return () => {
      keyboardHandler.unregisterKey('h');
    };
  }, []);

  const handleEditSale = (sale) => {
    // If we're on dashboard, we might want to navigate to Sales screen with this sale
    // For now, let's at least show we can load it.
    // In a real app with routing, we'd use navigate('/sales') and pass the sale data.
    if (window.confirm(`Load Sale ${sale.transactionId} for editing? This will redirect to Sales screen.`)) {
      sessionStorage.setItem('editSaleData', JSON.stringify(sale));
      window.location.href = '#/sales'; // Assuming hash routing or similar
    }
  };

  const currencySymbol = settings.currency === 'RS' ? 'Rs.' : (settings.currency === 'USD' ? '$' : settings.currency);

  const getDayName = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { weekday: 'short' });
  };

  if (loading) {
    return (
      <div className="fluid-container" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <div className="initializing-matrix-spinner" style={{ marginBottom: '20px' }}></div>
        <div style={{ color: 'var(--text-main)', fontSize: '1.2rem', fontFamily: 'monospace' }}>INITIALIZING MATRIX...</div>
      </div>
    );
  }

  if (dashboardData.error) {
    return (
      <div className="fluid-container" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100vh', padding: '2rem', textAlign: 'center' }}>
        <svg style={{ width: '64px', height: '64px', marginBottom: '1.5rem', opacity: 0.8, color: 'var(--accent-red)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '0.5rem', color: 'var(--text-main)' }}>DATA STREAM INTERRUPTED</h2>
        <p style={{ color: 'var(--text-muted)', maxWidth: '400px', marginBottom: '2rem' }}>{dashboardData.error}</p>
        <button
          onClick={() => window.location.reload()}
          style={{ padding: '0.75rem 2rem', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--glass-bg)', color: 'var(--text-main)', cursor: 'pointer' }}
        >
          RECALIBRATE SYSTEM
        </button>
      </div>
    );
  }

  return (
    <div className="fluid-container">
      <header style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 className="header-title" style={{ fontSize: '3rem', lineHeight: '1' }}>Command Center</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>Real-time Operations Monitor</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ width: '8px', height: '8px', background: 'var(--accent-success)', borderRadius: '50%', boxShadow: '0 0 10px var(--accent-success)' }}></span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 'bold' }}>LIVE FEED ACTIVE</span>
        </div>
      </header>

      {/* Main Bento Grid */}
      <div className="bento-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gridAutoRows: 'minmax(180px, auto)', gap: '1.5rem', marginBottom: '2rem' }}>

        {/* KPI: Sales */}
        <GlassCard tiltEffect={true} style={{ gridColumn: 'span 1', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Today's Revenue</h3>
          <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: 'var(--accent-success)' }}>
            {currencySymbol}{(dashboardData?.summary?.todaySales || 0).toLocaleString()}
          </div>
        </GlassCard>

        {/* KPI: Inventory */}
        <GlassCard tiltEffect={true} style={{ gridColumn: 'span 1', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total SKUs</h3>
          <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: 'var(--accent-primary)' }}>
            {(dashboardData?.summary?.totalProducts || 0).toLocaleString()}
          </div>
        </GlassCard>

        {/* KPI: Staff */}
        <GlassCard tiltEffect={true} style={{ gridColumn: 'span 1', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Active Staff</h3>
          <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: 'var(--accent-warning)' }}>
            {dashboardData?.summary?.totalUsers || 0}
          </div>
        </GlassCard>

        {/* KPI: Alerts */}
        <GlassCard tiltEffect={true} style={{ gridColumn: 'span 1', display: 'flex', flexDirection: 'column', justifyContent: 'center', border: (dashboardData?.summary?.lowStockItems || 0) > 0 ? '1px solid var(--accent-danger)' : undefined }}>
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Stock Alerts</h3>
          <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: (dashboardData?.summary?.lowStockItems || 0) > 0 ? 'var(--accent-danger)' : 'var(--text-main)' }}>
            {dashboardData?.summary?.lowStockItems || 0}
          </div>
        </GlassCard>

        {/* Weekly Chart (Large Span) */}
        <GlassCard style={{ gridColumn: 'span 2', gridRow: 'span 2' }}>
          <h3 style={{ marginTop: 0 }}>Weekly Performance</h3>
          <div style={{ display: 'flex', alignItems: 'flex-end', height: '250px', gap: '8px', paddingBottom: '1rem' }}>
            {(dashboardData?.weeklySales || []).map((day, i) => {
              const max = Math.max(0, ...(dashboardData?.weeklySales || []).map(d => parseFloat(d.total || 0))) || 100;
              const h = (parseFloat(day.total) / max) * 100;
              return (
                <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                  <div style={{
                    width: '100%',
                    height: `${h}%`,
                    background: 'linear-gradient(to top, var(--accent-primary), var(--accent-secondary))',
                    borderRadius: '4px 4px 0 0',
                    opacity: 0.8,
                    transition: 'height 1s cubic-bezier(0.2, 0.8, 0.2, 1)'
                  }} />
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{getDayName(day.date)}</span>
                </div>
              );
            })}
          </div>
        </GlassCard>

        {/* Top Products */}
        <GlassCard style={{ gridColumn: 'span 2', gridRow: 'span 2', overflow: 'hidden' }}>
          <h3 style={{ marginTop: 0 }}>Top Performers</h3>
          <ul style={{ padding: 0, listStyle: 'none' }}>
            {dashboardData.topProducts.slice(0, 5).map((p, i) => (
              <li key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem 0', borderBottom: '1px solid var(--glass-border)' }}>
                <div>
                  <span style={{ fontWeight: '500', display: 'block' }}>{p.name}</span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{p.quantity} units</span>
                </div>
                <span style={{ fontWeight: 'bold', color: 'var(--accent-success)' }}>{currencySymbol}{parseFloat(p.revenue).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </GlassCard>

      </div>
    </div>
  );
};

export default DashboardScreen;