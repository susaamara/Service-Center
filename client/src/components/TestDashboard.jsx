import React, { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import GlassCard from './common/GlassCard';
import { get } from '../utils/api';
import '../styles/antigravity.css';

const TestDashboard = () => {
  const { settings } = useSettings();
  const [loading, setLoading] = useState(true);
  const [testData, setTestData] = useState({
    kpi1: { value: 0, label: 'Test Metric 1', color: 'var(--accent-primary)' },
    kpi2: { value: 0, label: 'Test Metric 2', color: 'var(--accent-success)' },
    kpi3: { value: 0, label: 'Test Metric 3', color: 'var(--accent-warning)' },
    kpi4: { value: 0, label: 'Test Metric 4', color: 'var(--accent-danger)' }
  });

  // Simulate data loading
  useEffect(() => {
    const loadTestData = async () => {
      setLoading(true);
      try {
        // Simulate API call delay
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Generate test data
        setTestData({
          kpi1: { value: Math.floor(Math.random() * 10000) + 5000, label: 'Sales Volume', color: 'var(--accent-primary)' },
          kpi2: { value: Math.floor(Math.random() * 500) + 100, label: 'Active Users', color: 'var(--accent-success)' },
          kpi3: { value: Math.floor(Math.random() * 100) + 25, label: 'Pending Tasks', color: 'var(--accent-warning)' },
          kpi4: { value: Math.floor(Math.random() * 20) + 5, label: 'System Alerts', color: 'var(--accent-danger)' }
        });
      } catch (error) {
        console.error('Error loading test data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadTestData();
  }, []);

  if (loading) {
    return (
      <div className="fluid-container" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <div className="initializing-matrix-spinner" style={{ marginBottom: '20px' }}></div>
        <div style={{ color: 'var(--text-main)', fontSize: '1.2rem', fontFamily: 'monospace' }}>LOADING TEST DASHBOARD...</div>
      </div>
    );
  }

  return (
    <div className="fluid-container">
      <header style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 className="header-title" style={{ fontSize: '3rem', lineHeight: '1' }}>Test Dashboard</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>Experimental Analytics Interface</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ width: '8px', height: '8px', background: 'var(--accent-success)', borderRadius: '50%', boxShadow: '0 0 10px var(--accent-success)' }}></span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 'bold' }}>TEST MODE ACTIVE</span>
        </div>
      </header>

      {/* Main Bento Grid */}
      <div className="bento-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gridAutoRows: 'minmax(180px, auto)', gap: '1.5rem', marginBottom: '2rem' }}>
        
        {/* KPI Cards */}
        {Object.entries(testData).map(([key, data]) => (
          <GlassCard key={key} tiltEffect={true} style={{ gridColumn: 'span 1', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <h3 style={{ fontSize: '0.9rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{data.label}</h3>
            <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: data.color }}>
              {data.value.toLocaleString()}
            </div>
            <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-dim)' }}>
              {key === 'kpi1' && '+12.5% vs yesterday'}
              {key === 'kpi2' && 'Active now'}
              {key === 'kpi3' && 'Requires attention'}
              {key === 'kpi4' && 'Needs review'}
            </p>
          </GlassCard>
        ))}

        {/* Chart Placeholder */}
        <GlassCard style={{ gridColumn: 'span 2', gridRow: 'span 2' }}>
          <h3 style={{ marginTop: 0 }}>Performance Trends</h3>
          <div style={{ display: 'flex', alignItems: 'flex-end', height: '250px', gap: '8px', paddingBottom: '1rem' }}>
            {[65, 45, 80, 30, 90, 55, 75].map((value, i) => (
              <div key={i} style={{ 
                flex: 1, 
                display: 'flex', 
                flexDirection: 'column', 
                alignItems: 'center', 
                gap: '5px' 
              }}>
                <div style={{
                  width: '100%',
                  height: `${value}%`,
                  background: 'linear-gradient(to top, var(--accent-primary), var(--accent-secondary))',
                  borderRadius: '4px 4px 0 0',
                  opacity: 0.8,
                  transition: 'height 1s cubic-bezier(0.2, 0.8, 0.2, 1)'
                }} />
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>

        {/* Data Table */}
        <GlassCard style={{ gridColumn: 'span 2', overflow: 'hidden' }}>
          <h3 style={{ marginTop: 0 }}>Recent Activity</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-main)' }}>
                  <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>Activity</th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>User</th>
                  <th style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>Time</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { activity: 'Product Added', user: 'admin', time: '2 min ago' },
                  { activity: 'Sale Completed', user: 'cashier1', time: '5 min ago' },
                  { activity: 'Inventory Updated', user: 'manager', time: '12 min ago' },
                  { activity: 'Report Generated', user: 'analyst', time: '18 min ago' },
                  { activity: 'User Login', user: 'supervisor', time: '25 min ago' }
                ].map((item, index) => (
                  <tr 
                    key={index} 
                    style={{ 
                      backgroundColor: index % 2 === 0 ? 'var(--bg-main)' : 'var(--bg-card)',
                      borderBottom: '1px solid var(--border-light)'
                    }}
                  >
                    <td style={{ padding: '1rem', fontWeight: '500' }}>{item.activity}</td>
                    <td style={{ padding: '1rem', color: 'var(--text-muted)' }}>{item.user}</td>
                    <td style={{ padding: '1rem', textAlign: 'right', color: 'var(--text-dim)' }}>{item.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      </div>
    </div>
  );
};

export default TestDashboard;