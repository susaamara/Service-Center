import React, { useState, useEffect, useRef } from 'react';
import { useSalesState } from '../context/SalesContext';
import { useSettings } from '../context/SettingsContext';

const TestScreen = () => {
  const { cart, addProduct, removeItem, updateItemQuantity, total, discount, netTotal, completeSale } = useSalesState();
  const { settings } = useSettings();
  const [barcode, setBarcode] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [focusedRow, setFocusedRow] = useState(-1);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const barcodeInputRef = useRef(null);
  const lastInputTime = useRef(Date.now());
  const lastProcessedBarcode = useRef('');
  const lastProcessedTime = useRef(0);
  const isScannerInput = useRef(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Keyboard navigation handler
  useEffect(() => {
    const handleKeyDown = (e) => {
      // F2 - Simulated (not implemented in this simplified version)
      if (e.key === 'F2') {
        e.preventDefault();
      }
      // F8 - Simulated (not implemented in this simplified version)
      else if (e.key === 'F8') {
        e.preventDefault();
      }
      // F10 - Complete sale
      else if (e.key === 'F10') {
        e.preventDefault();
        if (cart.length > 0) {
          handleCompleteSale();
        }
      }
      // ArrowDown - Navigate down in cart
      else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedRow(prev => Math.min(prev + 1, cart.length - 1));
      }
      // ArrowUp - Navigate up in cart
      else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedRow(prev => Math.max(prev - 1, -1));
      }
      // Enter - Edit focused row
      else if (e.key === 'Enter' && focusedRow >= 0) {
        e.preventDefault();
        // Edit functionality would be implemented here
      }
      // Delete - Remove focused item
      else if (e.key === 'Delete' && focusedRow >= 0) {
        e.preventDefault();
        removeItem(cart[focusedRow].id);
        setFocusedRow(prev => Math.max(-1, prev - 1));
      }
      // Plus (+) - Increase quantity of focused item
      else if (e.key === '+' && focusedRow >= 0) {
        e.preventDefault();
        const currentItem = cart[focusedRow];
        if (currentItem) {
          updateItemQuantity(currentItem.id, currentItem.quantity + 1);
        }
      }
      // Minus (-) - Decrease quantity of focused item
      else if (e.key === '-' && focusedRow >= 0) {
        e.preventDefault();
        const currentItem = cart[focusedRow];
        if (currentItem && currentItem.quantity > 1) {
          updateItemQuantity(currentItem.id, currentItem.quantity - 1);
        }
      }
      // Ctrl + Shift + P - Cycle payment method
      else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        const paymentMethods = ['cash', 'card', 'digital'];
        const currentIndex = paymentMethods.indexOf(paymentMethod);
        const nextIndex = (currentIndex + 1) % paymentMethods.length;
        setPaymentMethod(paymentMethods[nextIndex]);
      }
      // Alt + C - Switch to Cash
      else if (e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setPaymentMethod('cash');
      }
      // Alt + D - Switch to Card
      else if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setPaymentMethod('card');
      }
      // Alt + G - Switch to Digital
      else if (e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setPaymentMethod('digital');
      }
      // Escape - Clear focus
      else if (e.key === 'Escape') {
        setFocusedRow(-1);
        setBarcode('');
        barcodeInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [focusedRow, cart, updateItemQuantity, removeItem, completeSale, paymentMethod]);

  // Handle barcode scanning
  const handleBarcodeChange = (e) => {
    const value = e.target.value;
    setBarcode(value);

    // Calculate time since last input
    const currentTime = Date.now();
    const timeDiff = currentTime - lastInputTime.current;
    lastInputTime.current = currentTime;

    // If input is fast (likely from scanner), set the scanner flag
    if (timeDiff < 50) {
      isScannerInput.current = true;
    }

    // Prevent duplicate processing of the same barcode within a short time window
    const timeSinceLastProcess = currentTime - lastProcessedTime.current;
    const isDuplicate = value === lastProcessedBarcode.current && timeSinceLastProcess < 500;

    // Clear any existing timeout to prevent duplicate processing
    if (window.scanTimeout) {
      clearTimeout(window.scanTimeout);
    }

    // If this is a new input after a pause (likely a scan), process immediately
    if (timeDiff > 100 && !isDuplicate) {
      if (value.length >= 8 && !isProcessing) {
        handleBarcodeAutoSubmit(value);
        lastProcessedBarcode.current = value;
        lastProcessedTime.current = currentTime;
        isScannerInput.current = false;
      }
    } else if (!isDuplicate) {
      // For ongoing typing, set a timeout to process when input stops
      if (value.length >= 8) {
        window.scanTimeout = setTimeout(() => {
          if (!isProcessing) {
            handleBarcodeAutoSubmit(value);
            lastProcessedBarcode.current = value;
            lastProcessedTime.current = Date.now();
            isScannerInput.current = false;
          }
        }, 150);
      }
    }
  };

  const handleBarcodeAutoSubmit = async (barcodeValue) => {
    if (!barcodeValue || barcodeValue.length < 8) {
      return;
    }

    // Prevent processing if already processing
    if (isProcessing) {
      return;
    }

    setIsProcessing(true);

    try {
      // Fetch product by barcode
      const response = await fetch(`/api/products/barcode/${barcodeValue}`);
      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          // Add product to cart with specified quantity
          const productToAdd = {
            ...result.data,
            price: result.data.sellingPrice,
          };
          addProduct(productToAdd, quantity);
          setBarcode('');
        } else {
          alert('Product not found');
        }
      } else {
        alert('Error fetching product');
      }
    } catch (error) {
      console.error('Error adding product by barcode:', error);
      alert('Error connecting to server');
    } finally {
      setIsProcessing(false);
      setBarcode('');
      // Refocus the input after processing
      setTimeout(() => {
        barcodeInputRef.current?.focus();
      }, 50);
    }
  };

  const handleBarcodeKeyDown = (e) => {
    if (e.key === 'Enter' && barcode.trim() && !isProcessing) {
      // If this is a scanner input, we've likely already processed the barcode via input change
      if (!isScannerInput.current) {
        handleBarcodeAutoSubmit(barcode.trim());
        lastProcessedBarcode.current = barcode.trim();
        lastProcessedTime.current = Date.now();
      } else {
        isScannerInput.current = false;
      }
    } else if (e.key === 'Escape') {
      setBarcode('');
      barcodeInputRef.current?.focus();
    }
  };

  const handleCompleteSale = async () => {
    if (cart.length === 0) {
      alert('Cannot complete sale: Cart is empty');
      return;
    }

    try {
      await completeSale();
      alert('Sale completed successfully!');
      // Focus back to the barcode input for the next transaction
      setTimeout(() => {
        barcodeInputRef.current?.focus();
        setBarcode('');
      }, 100);
    } catch (error) {
      console.error('Error completing sale:', error);
      alert('Error completing sale');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', overflow: 'hidden' }}>
      {/* Main Content Area */}
      <div style={{ flex: 1, padding: '16px', overflow: 'auto', marginBottom: '60px' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          <h2 style={{ textAlign: 'center', marginBottom: '20px' }}>{settings.storeName} - Transaction Test</h2>
                    <p style={{ textAlign: 'center', marginBottom: '16px', color: 'var(--text-muted)' }}>{settings.storeAddress} | {settings.storePhone}</p>
          
          {/* Barcode Input Section */}
          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-md)', padding: '16px', marginBottom: '16px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border-light)' }}>
            <h3 style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <svg style={{ width: '20px', height: '20px' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
              </svg>
              Scan Item
            </h3>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <input
                ref={barcodeInputRef}
                type="text"
                value={barcode}
                onChange={handleBarcodeChange}
                onKeyDown={handleBarcodeKeyDown}
                placeholder="Scan barcode or type manually"
                style={{
                  flex: 1,
                  padding: '10px',
                  border: '1px solid var(--border-light)',
                  borderRadius: '4px',
                  fontSize: '16px',
                  backgroundColor: 'var(--bg-main)',
                  color: 'var(--text-main)'
                }}
                autoFocus
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <label htmlFor="qty-input">Qty:</label>
                <input
                  id="qty-input"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                  style={{
                    width: '70px',
                    padding: '6px',
                    border: '1px solid var(--border-light)',
                    borderRadius: '4px',
                    fontSize: '14px',
                    backgroundColor: 'var(--bg-main)',
                    color: 'var(--text-main)'
                  }}
                  disabled={isProcessing}
                />
              </div>
              <button
                onClick={() => handleBarcodeAutoSubmit(barcode)}
                style={{
                  padding: '10px 16px',
                  backgroundColor: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: isProcessing ? 'not-allowed' : 'pointer',
                  opacity: isProcessing ? 0.6 : 1
                }}
                disabled={isProcessing || !barcode}
              >
                {isProcessing ? 'Adding...' : 'Add Item'}
              </button>
            </div>
          </div>

          {/* Transaction Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
            {/* Current Transaction */}
            <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-md)', padding: '16px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border-light)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h3 style={{ margin: 0 }}>Current Transaction</h3>
                <div style={{ fontSize: '14px', color: 'var(--text-muted)' }}>{cart.length} {cart.length === 1 ? 'item' : 'items'} in cart</div>
              </div>
              
              {cart.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                  <p>No items in cart</p>
                  <p style={{ fontSize: '14px' }}>Scan a barcode to begin</p>
                </div>
              ) : (
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--border-light)' }}>
                        <th style={{ textAlign: 'left', padding: '8px', fontSize: '14px' }}>Product</th>
                        <th style={{ textAlign: 'right', padding: '8px', fontSize: '14px' }}>Price</th>
                        <th style={{ textAlign: 'center', padding: '8px', fontSize: '14px' }}>Qty</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cart.map((item, index) => (
                        <tr 
                          key={`${item.id}-${index}`} 
                          style={{ 
                            borderBottom: '1px solid var(--border-light)',
                            backgroundColor: focusedRow === index ? 'var(--primary-subtle)' : 'transparent',
                            cursor: 'pointer'
                          }}
                          onClick={() => setFocusedRow(index)}
                        >
                          <td style={{ padding: '8px', fontSize: '14px' }}>{item.name || 'Unknown Product'}</td>
                          <td style={{ padding: '8px', textAlign: 'right', fontSize: '14px' }}>{settings.currency === 'RS' ? 'Rs' : settings.currency}{Number(item.price || 0).toFixed(2)}</td>
                          <td style={{ padding: '8px', textAlign: 'center', fontSize: '14px' }}>{item.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Summary */}
            <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-md)', padding: '16px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border-light)' }}>
              <h3 style={{ margin: '0 0 16px 0' }}>Transaction Summary</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Items:</span>
                  <span>{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Subtotal:</span>
                  <span>{settings.currency === 'RS' ? 'Rs' : settings.currency}{Number(total || 0).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Discount:</span>
                  <span>-{settings.currency === 'RS' ? 'Rs' : settings.currency}{Number(discount || 0).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', borderTop: '1px solid var(--border-light)', paddingTop: 'clamp(6px, 1.2vw, 10px)', marginTop: 'clamp(6px, 1.2vw, 10px)' }}>
                  <span>Total:</span>
                  <span>{settings.currency === 'RS' ? 'Rs' : settings.currency}{Number(netTotal || 0).toFixed(2)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'clamp(8px, 1.6vw, 12px)', paddingTop: 'clamp(6px, 1.2vw, 10px)', borderTop: '1px dashed var(--border-light)' }}>
                  <span>Payment Method:</span>
                  <select 
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    style={{
                      border: '1px solid var(--border-light)',
                      borderRadius: '4px',
                      padding: 'clamp(4px, 0.8vw, 6px)',
                      fontSize: 'clamp(12px, 2.4vw, 14px)',
                      cursor: 'pointer',
                      minWidth: 'clamp(80px, 15vw, 120px)',
                      backgroundColor: 'var(--bg-main)',
                      color: 'var(--text-main)'
                    }}
                  >
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="digital">Digital</option>
                  </select>
                </div>
              </div>
              <button
                onClick={handleCompleteSale}
                disabled={cart.length === 0}
                style={{
                  width: '100%',
                  padding: '12px',
                  backgroundColor: cart.length > 0 ? 'var(--success)' : 'var(--border-light)',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: cart.length > 0 ? 'pointer' : 'not-allowed',
                  marginTop: '16px',
                  fontWeight: 'bold'
                }}
              >
                Complete Sale (F10)
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="shortcuts-footer">
        <div className="shortcuts-content">
          <div className="shortcuts-list">
            <span className="shortcut-group"><kbd className="shortcut-tag">F2</kbd> Search Product</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">F8</kbd> Quick Product</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">F10</kbd> Complete Sale</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">↑↓</kbd> Navigate Items</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">Enter</kbd> Edit Item</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">Del</kbd> Remove Item</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">+</kbd> Increase Qty</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">-</kbd> Decrease Qty</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">Ctrl+Shift+P</kbd> Cycle Payment</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">Alt+C</kbd> Cash</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">Alt+D</kbd> Card</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">Alt+G</kbd> Digital</span>
            <span className="shortcut-group"><kbd className="shortcut-tag">Esc</kbd> Clear/Close</span>
          </div>
          <div style={{ textAlign: 'center', marginTop: '8px' }}>
            <span>Items in cart: {cart.length}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TestScreen;