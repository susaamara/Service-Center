import React from 'react';

const StockReports = () => {
  return (
    <div className="stock-reports">
      <div style={{ textAlign: 'center', padding: '40px' }}>
        <h2 style={{ color: 'var(--text-main)', margin: 0 }}>Stock Reports & Analytics</h2>
        <p style={{ color: 'var(--text-muted)', marginTop: '16px' }}>
          Comprehensive inventory reporting and forecasting.
        </p>
        <div style={{ marginTop: '32px', padding: '24px', backgroundColor: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
          <h3 style={{ color: 'var(--text-main)', marginTop: 0 }}>Features Coming Soon:</h3>
          <ul style={{ textAlign: 'left', maxWidth: '400px', margin: '16px auto', color: 'var(--text-muted)' }}>
            <li>Stock level reports</li>
            <li>Inventory turnover analysis</li>
            <li>Demand forecasting</li>
            <li>ABC analysis</li>
            <li>Reorder recommendations</li>
            <li>Stock aging reports</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default StockReports;