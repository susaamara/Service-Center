import React from 'react';

const BatchTracking = () => {
  return (
    <div className="batch-tracking">
      <div style={{ textAlign: 'center', padding: '40px' }}>
        <h2>Batch & Serial Tracking</h2>
        <p style={{ color: '#666', marginTop: '16px' }}>
          Track products by batch numbers, serial numbers, and expiration dates.
        </p>
        <div style={{ marginTop: '32px', padding: '24px', backgroundColor: '#f8f9fa', borderRadius: '8px' }}>
          <h3>Features Coming Soon:</h3>
          <ul style={{ textAlign: 'left', maxWidth: '400px', margin: '16px auto' }}>
            <li>Batch number assignment</li>
            <li>Serial number tracking</li>
            <li>Expiration date management</li>
            <li>Lot traceability</li>
            <li>First-expiry-first-out (FEFO) sorting</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default BatchTracking;