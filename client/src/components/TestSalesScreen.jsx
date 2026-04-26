import React, { useEffect } from 'react';
import './SalesScreen.css';

/**
 * Test Sales Screen – same 3-panel layout as SalesScreen but with no scrolling.
 * For testing: verify no scrollbars appear in left, center, or right panels.
 * Navigate to /sales-test to view.
 */
const TestSalesScreen = () => {
  useEffect(() => {
    const appContent = document.querySelector('.app-content');
    if (appContent) {
      const prev = { overflow: appContent.style.overflow, overflowX: appContent.style.overflowX, overflowY: appContent.style.overflowY };
      appContent.style.overflow = 'hidden';
      appContent.style.overflowX = 'hidden';
      appContent.style.overflowY = 'hidden';
      return () => {
        appContent.style.overflow = prev.overflow;
        appContent.style.overflowX = prev.overflowX;
        appContent.style.overflowY = prev.overflowY;
      };
    }
  }, []);

  const noScroll = { overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden' };

  return (
    <div className="pos-container" style={noScroll}>
      <div className="pos-content" style={noScroll}>
        <div style={{ background: '#059669', color: 'white', padding: '8px 16px', textAlign: 'center', fontWeight: 700, marginBottom: 8 }}>
          Test Sales Screen — No scrolling (for testing)
        </div>
        <div className="sales-screen-container" style={noScroll}>
          {/* Left Panel */}
          <div className="sales-left-panel" style={{ padding: '1rem', borderRadius: '16px', ...noScroll }}>
            <h2 className="sales-heading-2" style={{ margin: 0 }}>Left Panel</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, ...noScroll }}>
              <input type="text" placeholder="Scan or product name" className="sales-barcode-scan-field" readOnly style={{ pointerEvents: 'none' }} />
              <label className="sales-text" style={{ fontSize: 12, color: '#6b7280' }}>Quantity</label>
              <input type="number" value="1" readOnly className="sales-input" style={{ pointerEvents: 'none' }} />
              <label className="sales-text" style={{ fontSize: 12, color: '#6b7280' }}>Price</label>
              <input type="number" value="0.00" readOnly className="sales-input" style={{ pointerEvents: 'none' }} />
            </div>
            <div className="quick-actions-grid" style={{ marginTop: 12 }}>
              <button type="button" className="sales-button sales-button-gray" disabled>Action 1</button>
              <button type="button" className="sales-button sales-button-gray" disabled>Action 2</button>
            </div>
          </div>

          {/* Center Panel */}
          <div className="sales-center-panel" style={noScroll}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexShrink: 0 }}>
              <h2 className="sales-heading-2">Current Transaction</h2>
              <span className="sales-text" style={{ color: '#6b7280' }}>2 items in cart</span>
            </div>
            <div className="cart-table-container" style={noScroll}>
              <table className="cart-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th style={{ textAlign: 'right' }}>Price</th>
                    <th style={{ textAlign: 'right' }}>Qty</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Test Product A</td><td style={{ textAlign: 'right' }}>LKR 100.00</td><td style={{ textAlign: 'center' }}>1</td></tr>
                  <tr><td>Test Product B</td><td style={{ textAlign: 'right' }}>LKR 50.00</td><td style={{ textAlign: 'center' }}>2</td></tr>
                </tbody>
              </table>
            </div>
            <div style={{ padding: '8px 12px', borderTop: '1px solid #eee', display: 'flex', justifyContent: 'center', gap: 10, backgroundColor: '#f9fafb', flexShrink: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>PAGE 1 / 1</span>
            </div>
          </div>

          {/* Right Panel */}
          <div className="sales-right-panel" style={noScroll}>
            <h2 className="sales-heading-2" style={{ marginBottom: 12 }}>Summary</h2>
            <div className="summary-section">
              <div className="summary-row"><span className="sales-text">Items:</span><span>2</span></div>
              <div className="summary-row"><span className="sales-text">Subtotal:</span><span>LKR 200.00</span></div>
              <div className="summary-row summary-total"><span>Total:</span><span>LKR 200.00</span></div>
            </div>
            <button type="button" className="complete-sale-button" disabled>Complete Sale (test)</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TestSalesScreen;
