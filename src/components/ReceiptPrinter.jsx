import React, { forwardRef, useImperativeHandle, useRef } from 'react';

// Receipt component that will be printed
const Receipt = forwardRef(({ saleData, businessInfo }, ref) => {
  useImperativeHandle(ref, () => ({
    print: () => window.print()
  }));

  // Calculate totals
  const subtotal = saleData.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const totalDiscount = saleData.items.reduce((sum, item) => sum + (item.discount || 0), 0);
  const tax = saleData.tax || ((subtotal - totalDiscount) * 0.08); // Default 8% tax if not provided
  const netTotal = saleData.total || (subtotal - totalDiscount + tax);

  return (
    <div className="receipt-container" style={{ fontFamily: 'monospace', fontSize: '16px', width: '80mm', margin: '0', padding: '0' }}>
      {/* Business Information */}
      {businessInfo.name && (
        <div className="header text-center mb-3">
          <h2 className="text-lg font-bold" style={{ textAlign: 'center', fontSize: '18px' }}>{businessInfo.name}</h2>
          {businessInfo.address && <p style={{ textAlign: 'center', fontSize: '12px' }}>{businessInfo.address}</p>}
          {businessInfo.phone && <p style={{ textAlign: 'center', fontSize: '12px' }}>{businessInfo.phone}</p>}
          <hr style={{ margin: '8px 0' }} />
        </div>
      )}

      {/* Receipt Title */}
      <div className="receipt-title text-center mb-2">
        <h3 style={{ textAlign: 'center', fontSize: '18px', fontWeight: 'bold' }}>SALES RECEIPT</h3>
        <p style={{ textAlign: 'center', fontSize: '14px' }}>Receipt #: {saleData.receiptNumber || '00000'}</p>
        <p style={{ textAlign: 'center', fontSize: '14px' }}>Date: {saleData.date || new Date().toLocaleString()}</p>
        <p style={{ textAlign: 'center', fontSize: '14px' }}>Cashier: {saleData.cashier || 'CASHIER'}</p>
        <hr style={{ margin: '8px 0' }} />
      </div>

      {/* Items */}
      <div className="items mb-2">
        {saleData.items && saleData.items.map((item, index) => (
          <div key={index} className="item" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
            <span style={{ flex: 3, fontSize: '14px' }}>
              {item.name.substring(0, 20)}{item.name.length > 20 ? '...' : ''}
            </span>
            <span style={{ flex: 1, textAlign: 'right', fontSize: '14px' }}>
              {item.quantity}x${item.price.toFixed(2)}
            </span>
          </div>
        ))}
      </div>

      <hr style={{ margin: '8px 0' }} />

      {/* Totals */}
      <div className="totals">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
          <span style={{ fontSize: '14px' }}>SUBTOTAL:</span>
          <span style={{ fontSize: '14px' }}>${subtotal.toFixed(2)}</span>
        </div>
        {totalDiscount > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
            <span style={{ fontSize: '14px' }}>DISCOUNT:</span>
            <span style={{ fontSize: '14px' }}>${totalDiscount.toFixed(2)}</span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
          <span style={{ fontSize: '14px' }}>TAX:</span>
          <span style={{ fontSize: '14px' }}>${tax.toFixed(2)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginTop: '6px', borderTop: '1px solid #000', paddingTop: '6px' }}>
          <span style={{ fontSize: '16px' }}>TOTAL:</span>
          <span style={{ fontSize: '16px' }}>${netTotal.toFixed(2)}</span>
        </div>
      </div>

      <hr style={{ margin: '8px 0' }} />

      {/* Payment Info */}
      <div className="payment-info mb-2">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
          <span style={{ fontSize: '14px' }}>PAYMENT METHOD:</span>
          <span style={{ fontSize: '14px' }}>{saleData.paymentMethod || 'CASH'}</span>
        </div>
        {saleData.tenderedAmount && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
            <span style={{ fontSize: '14px' }}>TENDERED:</span>
            <span style={{ fontSize: '14px' }}>${saleData.tenderedAmount.toFixed(2)}</span>
          </div>
        )}
        {saleData.change && (
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
            <span style={{ fontSize: '14px' }}>CHANGE:</span>
            <span style={{ fontSize: '14px' }}>${saleData.change.toFixed(2)}</span>
          </div>
        )}
      </div>

      <hr style={{ margin: '8px 0' }} />

      {/* Footer */}
      <div className="footer text-center" style={{ textAlign: 'center', fontSize: '14px', marginTop: '12px' }}>
        <p>Thank you for your business!</p>
        {saleData.notes && <p>*** {saleData.notes} ***</p>}
        <p style={{ marginTop: '10px', fontWeight: 'bold' }}>Visit Again Soon!</p>
        <p style={{ marginTop: '3px', fontSize: '12px', fontWeight: 'normal' }}>Softimage Nexus POS</p>
      </div>
    </div>
  );
});

Receipt.displayName = 'Receipt';

// Receipt Printer Component
const ReceiptPrinter = ({ saleData, businessInfo = {}, isPrinting = false, onPrintComplete }) => {
  const componentRef = useRef();

  // Trigger print when isPrinting changes to true
  React.useEffect(() => {
    if (isPrinting && componentRef.current) {
      // Wait for the component to render, then print
      setTimeout(() => {
        componentRef.current.print();
        if (onPrintComplete) {
          onPrintComplete();
        }
      }, 100);
    }
  }, [isPrinting, onPrintComplete]);

  // CSS for print styling
  const printCSS = `
    @media print {
      body * {
        visibility: hidden;
      }
      .receipt-container, .receipt-container * {
        visibility: visible;
      }
      .receipt-container {
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        max-width: 80mm; /* Standard thermal printer width */
        font-size: 16px;
        line-height: 1.4;
        margin: 0;
        padding: 0;
      }
      @page {
        size: 80mm auto; /* Or 58mm depending on printer */
        margin: 0;
      }
    }
  `;

  return (
    <>
      <style>{printCSS}</style>
      <Receipt ref={componentRef} saleData={saleData} businessInfo={businessInfo} />
    </>
  );
};

export default ReceiptPrinter;