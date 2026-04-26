import React, { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import GlassCard from './common/GlassCard';
import { get } from '../utils/api';
import '../styles/antigravity.css';

const T2DDashboard = () => {
  const { settings } = useSettings();
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState({
    summary: { todaySales: 0, totalProducts: 0, totalUsers: 0, lowStockItems: 0 },
    weeklySales: [],
    topProducts: [],
    recentSales: [],
    paymentStats: []
  });

  // Simulate data loading with enhanced visual effects
  useEffect(() => {
    const loadDashboardData = async () => {
      setLoading(true);
      try {
        // Simulate API delay for better UX
        await new Promise(resolve => setTimeout(resolve, 1200));
        
        // Generate enhanced mock data
        setDashboardData({
          summary: {
            todaySales: Math.floor(Math.random() * 15000) + 8000,
            totalProducts: Math.floor(Math.random() * 200) + 150,
            totalUsers: Math.floor(Math.random() * 15) + 8,
            lowStockItems: Math.floor(Math.random() * 12) + 3
          },
          weeklySales: [
            { date: '2026-01-28', total: Math.floor(Math.random() * 3000) + 1500 },
            { date: '2026-01-29', total: Math.floor(Math.random() * 3000) + 1500 },
            { date: '2026-01-30', total: Math.floor(Math.random() * 3000) + 1500 },
            { date: '2026-01-31', total: Math.floor(Math.random() * 3000) + 1500 },
            { date: '2026-02-01', total: Math.floor(Math.random() * 3000) + 1500 },
            { date: '2026-02-02', total: Math.floor(Math.random() * 3000) + 1500 },
            { date: '2026-02-03', total: Math.floor(Math.random() * 3000) + 1500 }
          ],
          topProducts: [
            { name: 'Premium Widget A', quantity: Math.floor(Math.random() * 50) + 20, revenue: (Math.random() * 2000 + 500).toFixed(2) },
            { name: 'Deluxe Gadget B', quantity: Math.floor(Math.random() * 50) + 20, revenue: (Math.random() * 2000 + 500).toFixed(2) },
            { name: 'Standard Tool C', quantity: Math.floor(Math.random() * 50) + 20, revenue: (Math.random() * 2000 + 500).toFixed(2) },
            { name: 'Advanced Device D', quantity: Math.floor(Math.random() * 50) + 20, revenue: (Math.random() * 2000 + 500).toFixed(2) },
            { name: 'Basic Component E', quantity: Math.floor(Math.random() * 50) + 20, revenue: (Math.random() * 2000 + 500).toFixed(2) }
          ],
          recentSales: [
            { id: 'TXN-001', date: new Date(), amount: (Math.random() * 500 + 100).toFixed(2), method: 'Card', cashier: 'john_doe' },
            { id: 'TXN-002', date: new Date(), amount: (Math.random() * 500 + 100).toFixed(2), method: 'Cash', cashier: 'jane_smith' },
            { id: 'TXN-003', date: new Date(), amount: (Math.random() * 500 + 100).toFixed(2), method: 'Mobile', cashier: 'mike_wilson' },
            { id: 'TXN-004', date: new Date(), amount: (Math.random() * 500 + 100).toFixed(2), method: 'Card', cashier: 'sarah_jones' },
            { id: 'TXN-005', date: new Date(), amount: (Math.random() * 500 + 100).toFixed(2), method: 'Cash', cashier: 'alex_brown' }
          ],
          paymentStats: [
            { method: 'Card', count: Math.floor(Math.random() * 20) + 10, total: (Math.random() * 5000 + 2000).toFixed(2) },
            { method: 'Cash', count: Math.floor(Math.random() * 20) + 10, total: (Math.random() * 3000 + 1000).toFixed(2) },
            { method: 'Mobile', count: Math.floor(Math.random() * 15) + 5, total: (Math.random() * 2000 + 500).toFixed(2) }
          ]
        });
      } catch (error) {
        console.error('Error loading dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, []);

  const currencySymbol = settings.currency === 'RS' ? 'Rs.' : (settings.currency === 'USD' ? '$' : settings.currency);

  const getDayName = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { weekday: 'short' });
  };

  if (loading) {
    return (
      <div className="fluid-container" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <div className="initializing-matrix-spinner" style={{ marginBottom: '20px', width: '60px', height: '60px' }}></div>
        <div style={{ color: 'var(--text-main)', fontSize: '1.2rem', fontFamily: 'monospace' }}>LOADING T_2_D DASHBOARD...</div>
        <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '10px' }}>Initializing advanced analytics</div>
      </div>
    );
  }

  return (
    <div className="fluid-container">
      {/* Enhanced Header */}
      <header style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 className="header-title" style={{ fontSize: '3.5rem', lineHeight: '1', background: 'linear-gradient(135deg, var(--accent-primary) 0%, var(--accent-secondary) 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            T²D Dashboard
          </h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '1.1rem' }}>Advanced Terminal-to-Database Analytics Interface</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ width: '12px', height: '12px', background: 'var(--accent-success)', borderRadius: '50%', boxShadow: '0 0 15px var(--accent-success)', animation: 'pulse 2s infinite' }}></span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 'bold' }}>T²D ACTIVE</span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ width: '12px', height: '12px', background: 'var(--accent-warning)', borderRadius: '50%', boxShadow: '0 0 15px var(--accent-warning)', animation: 'pulse 2s infinite 0.5s' }}></span>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 'bold' }}>REAL-TIME</span>
          </div>
        </div>
      </header>

      {/* Enhanced Bento Grid */}
      <div className="bento-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gridAutoRows: 'minmax(200px, auto)', gap: '2rem', marginBottom: '2rem' }}>
        
        {/* Enhanced KPI Cards with Animations */}
        <GlassCard tiltEffect={true} style={{ gridColumn: 'span 1', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: '-50%', left: '-50%', width: '200%', height: '200%', background: 'radial-gradient(circle, var(--accent-primary) 0%, transparent 70%)', opacity: 0.1, animation: 'rotate 15s linear infinite' }}></div>
          <h3 style={{ fontSize: '1rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '1rem', position: 'relative' }}>Today's Revenue</h3>
          <div style={{ fontSize: '3rem', fontWeight: '900', color: 'var(--accent-success)', position: 'relative', textShadow: '0 0 20px var(--accent-success)' }}>
            {currencySymbol}{(dashboardData?.summary?.todaySales || 0).toLocaleString()}
          </div>
          <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.9rem', color: 'var(--text-dim)', position: 'relative' }}>+15.8% vs yesterday</p>
        </GlassCard>

        <GlassCard tiltEffect={true} style={{ gridColumn: 'span 1', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: '-50%', left: '-50%', width: '200%', height: '200%', background: 'radial-gradient(circle, var(--accent-secondary) 0%, transparent 70%)', opacity: 0.1, animation: 'rotate 15s linear infinite reverse' }}></div>
          <h3 style={{ fontSize: '1rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '1rem', position: 'relative' }}>Total Inventory</h3>
          <div style={{ fontSize: '3rem', fontWeight: '900', color: 'var(--accent-primary)', position: 'relative', textShadow: '0 0 20px var(--accent-primary)' }}>
            {(dashboardData?.summary?.totalProducts || 0).toLocaleString()}
          </div>
          <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.9rem', color: 'var(--text-dim)', position: 'relative' }}>Active SKUs</p>
        </GlassCard>

        <GlassCard tiltEffect={true} style={{ gridColumn: 'span 1', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: '-50%', left: '-50%', width: '200%', height: '200%', background: 'radial-gradient(circle, var(--accent-warning) 0%, transparent 70%)', opacity: 0.1, animation: 'rotate 15s linear infinite' }}></div>
          <h3 style={{ fontSize: '1rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '1rem', position: 'relative' }}>Active Staff</h3>
          <div style={{ fontSize: '3rem', fontWeight: '900', color: 'var(--accent-warning)', position: 'relative', textShadow: '0 0 20px var(--accent-warning)' }}>
            {dashboardData?.summary?.totalUsers || 0}
          </div>
          <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.9rem', color: 'var(--text-dim)', position: 'relative' }}>Online now</p>
        </GlassCard>

        <GlassCard tiltEffect={true} style={{ gridColumn: 'span 1', display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center', position: 'relative', overflow: 'hidden', border: (dashboardData?.summary?.lowStockItems || 0) > 0 ? '2px solid var(--accent-danger)' : undefined }}>
          <div style={{ position: 'absolute', top: '-50%', left: '-50%', width: '200%', height: '200%', background: 'radial-gradient(circle, var(--accent-danger) 0%, transparent 70%)', opacity: 0.1, animation: 'rotate 15s linear infinite reverse' }}></div>
          <h3 style={{ fontSize: '1rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '1rem', position: 'relative' }}>Stock Alerts</h3>
          <div style={{ fontSize: '3rem', fontWeight: '900', color: (dashboardData?.summary?.lowStockItems || 0) > 0 ? 'var(--accent-danger)' : 'var(--text-main)', position: 'relative', textShadow: (dashboardData?.summary?.lowStockItems || 0) > 0 ? '0 0 20px var(--accent-danger)' : 'none' }}>
            {dashboardData?.summary?.lowStockItems || 0}
          </div>
          <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.9rem', color: 'var(--text-dim)', position: 'relative' }}>
            {(dashboardData?.summary?.lowStockItems || 0) > 0 ? 'Requires attention' : 'All good'}
          </p>
        </GlassCard>

        {/* Enhanced Weekly Chart */}
        <GlassCard style={{ gridColumn: 'span 2', gridRow: 'span 2', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '4px', background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary), var(--accent-success))' }}></div>
          <h3 style={{ marginTop: '1rem', marginBottom: '1.5rem', fontSize: '1.5rem', color: 'var(--text-main)' }}>Weekly Performance Analytics</h3>
          <div style={{ display: 'flex', alignItems: 'flex-end', height: '280px', gap: '12px', paddingBottom: '1.5rem', position: 'relative' }}>
            {(dashboardData?.weeklySales || []).map((day, i) => {
              const max = Math.max(0, ...(dashboardData?.weeklySales || []).map(d => parseFloat(d.total || 0))) || 100;
              const h = (parseFloat(day.total) / max) * 100;
              return (
                <div key={i} style={{ 
                  flex: 1, 
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center', 
                  gap: '8px',
                  position: 'relative'
                }}>
                  <div style={{
                    width: '100%',
                    height: `${h}%`,
                    background: `linear-gradient(to top, 
                      var(--accent-primary) 0%, 
                      var(--accent-secondary) ${h/2}%, 
                      var(--accent-success) 100%)`,
                    borderRadius: '8px 8px 0 0',
                    opacity: 0.9,
                    transition: 'all 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)',
                    boxShadow: '0 4px 20px rgba(99, 102, 241, 0.3)',
                    position: 'relative',
                    overflow: 'hidden'
                  }}>
                    <div style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      height: '100%',
                      background: 'linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.2) 100%)'
                    }}></div>
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '600' }}>
                    {getDayName(day.date)}
                  </span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', fontWeight: '500' }}>
                    {currencySymbol}{parseFloat(day.total).toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>
        </GlassCard>

        {/* Enhanced Top Products */}
        <GlassCard style={{ gridColumn: 'span 2', gridRow: 'span 2', overflow: 'hidden', position: 'relative' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '4px', background: 'linear-gradient(90deg, var(--accent-warning), var(--accent-danger))' }}></div>
          <h3 style={{ marginTop: '1rem', marginBottom: '1.5rem', fontSize: '1.5rem', color: 'var(--text-main)' }}>Top Performing Products</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '0 8px' }}>
              <thead>
                <tr>
                  <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '700', color: 'var(--text-main)', fontSize: '0.9rem' }}>PRODUCT</th>
                  <th style={{ padding: '1rem', textAlign: 'center', fontWeight: '700', color: 'var(--text-main)', fontSize: '0.9rem' }}>UNITS SOLD</th>
                  <th style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', color: 'var(--text-main)', fontSize: '0.9rem' }}>REVENUE</th>
                </tr>
              </thead>
              <tbody>
                {dashboardData.topProducts.slice(0, 5).map((product, index) => (
                  <tr 
                    key={index} 
                    style={{ 
                      background: 'var(--glass-bg)',
                      backdropFilter: 'blur(20px)',
                      borderRadius: '12px',
                      transition: 'all 0.3s ease',
                      transform: 'translateZ(0)'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateZ(0) translateY(-2px)';
                      e.currentTarget.style.boxShadow = '0 8px 25px rgba(0,0,0,0.15)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateZ(0) translateY(0)';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    <td style={{ padding: '1.2rem 1rem', fontWeight: '600', borderRadius: '12px 0 0 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ 
                          width: '32px', 
                          height: '32px', 
                          borderRadius: '50%', 
                          background: `linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'white',
                          fontWeight: 'bold',
                          fontSize: '0.8rem'
                        }}>
                          {index + 1}
                        </div>
                        <span>{product.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: '1.2rem 1rem', textAlign: 'center', fontWeight: '600', color: 'var(--accent-primary)' }}>
                      {product.quantity}
                    </td>
                    <td style={{ padding: '1.2rem 1rem', textAlign: 'right', fontWeight: '700', color: 'var(--accent-success)', borderRadius: '0 12px 12px 0' }}>
                      {currencySymbol}{parseFloat(product.revenue).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>

      </div>

      {/* Enhanced CSS Animations */}
      <style>{`
        @keyframes rotate {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.1); }
        }
        .glass-panel:hover {
          transform: translateY(-8px) translateZ(0);
          box-shadow: 0 20px 40px rgba(0,0,0,0.2);
        }
      `}</style>
    </div>
  );
};

export default T2DDashboard;