import React, { useState, useRef, useEffect } from 'react';

const BarcodeTestScreen = () => {
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scannedBarcodes, setScannedBarcodes] = useState([]);
  const [status, setStatus] = useState('Ready to scan');
  const [isProcessing, setIsProcessing] = useState(false);
  const barcodeInputRef = useRef(null);
  const lastInputTime = useRef(Date.now());

  // Simulate the API call to fetch product by barcode
  const fetchProductByBarcode = async (barcode) => {
    try {
      console.log('Making API call for barcode:', barcode);
      console.log('Full API URL:', `/api/products/barcode/${barcode}`);
      
      const response = await fetch(`/api/products/barcode/${barcode}`);
      console.log('Full response object:', response);
      console.log('Response status:', response.status);
      console.log('Response ok:', response.ok);
      
      if (response.ok) {
        const result = await response.json();
        console.log('Parsed JSON result:', result);
        
        if (result.success && result.data) {
          console.log('Successfully retrieved product:', result.data);
          return result.data;
        } else {
          console.log('API call succeeded but no product data found');
          return null;
        }
      } else {
        console.log('API call failed with status:', response.status);
        const errorText = await response.text();
        console.log('Error response text:', errorText);
        return null;
      }
    } catch (error) {
      console.error('Network error during API call:', error);
      console.error('Error details:', error.message);
      return null;
    }
  };

  const processScannedBarcode = async (barcode) => {
    if (!barcode || barcode.length < 8) {
      setStatus('Barcode too short');
      return;
    }

    setStatus('Processing...');
    setIsProcessing(true);
    
    try {
      console.log('Searching for product with barcode:', barcode);
      const product = await fetchProductByBarcode(barcode);
      
      if (product) {
        console.log('Found product:', product);
        setScannedBarcodes(prev => [...prev, {
          barcode,
          product,
          timestamp: new Date().toLocaleTimeString()
        }]);
        setStatus(`Added: ${product.name}`);
        setBarcodeInput(''); // Clear the input
      } else {
        setStatus('Product not found');
        console.log('Product not found:', barcode);
      }
    } catch (error) {
      setStatus('Error processing barcode');
      console.error('Error adding product by barcode:', error);
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle input changes with debouncing
  const handleInputChange = (e) => {
    const value = e.target.value;
    setBarcodeInput(value);
    setStatus(`Input: ${value} (${value.length} chars)`);

    // Calculate time since last input
    const currentTime = Date.now();
    const timeDiff = currentTime - lastInputTime.current;
    lastInputTime.current = currentTime;

    // If this is a new input after a pause (likely a scan), process immediately
    if (timeDiff > 100) { // More than 100ms since last input = likely complete scan
      if (value.length >= 8) {
        console.log('Detected complete scan, processing immediately:', value);
        processScannedBarcode(value);
      }
    } else {
      // For ongoing typing, set a timeout to process when input stops
      if (window.scanTimeout) {
        clearTimeout(window.scanTimeout);
      }
      
      window.scanTimeout = setTimeout(() => {
        if (value.length >= 8) {
          console.log('Detected complete input after pause, processing:', value);
          processScannedBarcode(value);
        }
      }, 150); // Wait 150ms after typing stops
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && barcodeInput.trim()) {
      console.log('Enter key pressed, processing:', barcodeInput);
      processScannedBarcode(barcodeInput.trim());
    } else if (e.key === 'Escape') {
      setBarcodeInput('');
      setStatus('Ready to scan');
    }
  };

  // Focus the input on mount
  useEffect(() => {
    barcodeInputRef.current?.focus();
    
    // Cleanup timeout on unmount
    return () => {
      if (window.scanTimeout) {
        clearTimeout(window.scanTimeout);
      }
    };
  }, []);

  const clearHistory = () => {
    setScannedBarcodes([]);
    setStatus('History cleared');
  };

  return (
    <div className="max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h1 className="text-3xl font-bold text-gray-800 mb-6 text-center">Barcode Scanner Test</h1>
      
      <div className="mb-6 p-4 bg-blue-50 rounded-lg">
        <h2 className="text-lg font-semibold mb-2">Current Status: <span className="font-normal">{status}</span></h2>
        <p className="text-sm text-gray-600">This screen tests barcode scanning functionality in isolation.</p>
      </div>

      <div className="mb-6">
        <label htmlFor="barcode-test" className="block text-sm font-medium text-gray-700 mb-2">
          Scan Barcode Below
        </label>
        <input
          ref={barcodeInputRef}
          id="barcode-test"
          type="text"
          value={barcodeInput}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder="Scan a barcode or type manually"
          className="w-full px-4 py-3 text-lg border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          disabled={isProcessing}
          autoFocus
        />
        <p className="mt-2 text-sm text-gray-500">
          {isProcessing ? 'Processing...' : `Characters: ${barcodeInput.length}/∞`}
        </p>
      </div>

      <div className="mb-6">
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-lg font-semibold text-gray-800">Scanned Items ({scannedBarcodes.length})</h2>
          <button
            onClick={clearHistory}
            className="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600 transition-colors"
          >
            Clear History
          </button>
        </div>
        
        {scannedBarcodes.length === 0 ? (
          <p className="text-gray-500 italic">No barcodes scanned yet. Scan a barcode to see it appear here.</p>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Time</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Barcode</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Product</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {scannedBarcodes.map((item, index) => (
                  <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="px-4 py-3 text-sm text-gray-500">{item.timestamp}</td>
                    <td className="px-4 py-3 text-sm font-mono">{item.barcode}</td>
                    <td className="px-4 py-3 text-sm font-medium">{item.product?.name || 'Unknown'}</td>
                    <td className="px-4 py-3 text-sm">${item.product?.sellingPrice || '0.00'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-gray-50 p-4 rounded-lg">
        <h3 className="font-medium text-gray-800 mb-2">Instructions:</h3>
        <ul className="list-disc pl-5 text-sm text-gray-600 space-y-1">
          <li>Scan a barcode using your scanner or type manually</li>
          <li>Products should be automatically added to the history when a complete barcode is detected</li>
          <li>Press Enter to manually process the current input</li>
          <li>Press Escape to clear the input field</li>
          <li>Test products in the database: 4792081013692, 1234567890123, 9876543210987</li>
        </ul>
      </div>
    </div>
  );
};

export default BarcodeTestScreen;