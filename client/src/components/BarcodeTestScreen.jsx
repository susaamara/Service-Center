import React, { useState, useRef, useEffect } from 'react';

const BarcodeTestScreen = () => {
  const [barcodeInput, setBarcodeInput] = useState('');
  const [quantity, setQuantity] = useState(1); // Add quantity state
  const [scannedBarcodes, setScannedBarcodes] = useState([]);
  const [status, setStatus] = useState('Ready to scan');
  const [isProcessing, setIsProcessing] = useState(false);
  const barcodeInputRef = useRef(null);
  const lastInputTime = useRef(Date.now());
  const lastProcessedBarcode = useRef(''); // Track the last processed barcode
  const lastProcessedTime = useRef(0); // Track when it was processed
  const isScannerInput = useRef(false); // Flag to identify scanner input vs manual input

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

    // Prevent processing if already processing or if this is a duplicate
    if (isProcessing) {
      return;
    }

    setStatus('Processing...');
    setIsProcessing(true);
    
    try {
      console.log('Searching for product with barcode:', barcode);
      const product = await fetchProductByBarcode(barcode);
      
      if (product) {
        console.log('Found product:', product);
        // Check if this exact barcode was already added recently to prevent duplicates
        const alreadyExists = scannedBarcodes.some(item => item.barcode === barcode && 
          Math.abs(new Date(item.timestamp).getTime() - Date.now()) < 1000); // Within last second

        if (!alreadyExists) {
          setScannedBarcodes(prev => [...prev, {
            barcode,
            product,
            quantity, // Add the selected quantity
            timestamp: new Date().toLocaleTimeString()
          }]);
          setStatus(`Added: ${product.name} (Qty: ${quantity})`);
        } else {
          setStatus('Duplicate detected, skipping');
        }
      } else {
        setStatus('Product not found');
        console.log('Product not found:', barcode);
      }
    } catch (error) {
      setStatus('Error processing barcode');
      console.error('Error adding product by barcode:', error);
    } finally {
      setIsProcessing(false);
      setBarcodeInput(''); // Clear the input
      // Refocus the input after processing
      setTimeout(() => {
        barcodeInputRef.current?.focus();
      }, 50);
    }
  };

  // Handle input changes with debouncing and duplicate prevention
  const handleInputChange = (e) => {
    const value = e.target.value;
    setBarcodeInput(value);
    setStatus(`Input: ${value} (${value.length} chars)`);

    // Calculate time since last input
    const currentTime = Date.now();
    const timeDiff = currentTime - lastInputTime.current;
    lastInputTime.current = currentTime;

    // If input is fast (likely from scanner), set the scanner flag
    if (timeDiff < 50) { // Less than 50ms between characters likely indicates scanner
      isScannerInput.current = true;
    }

    // Prevent duplicate processing of the same barcode within a short time window
    const timeSinceLastProcess = currentTime - lastProcessedTime.current;
    const isDuplicate = value === lastProcessedBarcode.current && timeSinceLastProcess < 500; // 500ms window

    // Clear any existing timeout to prevent duplicate processing
    if (window.scanTimeout) {
      clearTimeout(window.scanTimeout);
    }

    // If this is a new input after a pause (likely a scan), process immediately
    if (timeDiff > 100 && !isDuplicate) { // More than 100ms since last input = likely complete scan
      if (value.length >= 8 && !isProcessing) {
        console.log('Detected complete scan, processing immediately:', value);
        processScannedBarcode(value);
        lastProcessedBarcode.current = value;
        lastProcessedTime.current = currentTime;
        isScannerInput.current = false; // Reset scanner flag after processing
      }
    } else if (!isDuplicate) {
      // For ongoing typing, set a timeout to process when input stops
      if (value.length >= 8) {
        window.scanTimeout = setTimeout(() => {
          if (!isProcessing) {
            console.log('Detected complete input after pause, processing:', value);
            processScannedBarcode(value);
            lastProcessedBarcode.current = value;
            lastProcessedTime.current = Date.now();
            isScannerInput.current = false; // Reset scanner flag after processing
          }
        }, 150); // Wait 150ms after typing stops
      }
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && barcodeInput.trim() && !isProcessing) {
      // If this is a scanner input, we've likely already processed the barcode via input change
      // So we'll skip processing to avoid duplicates
      if (!isScannerInput.current) {
        console.log('Enter key pressed (manual input), processing:', barcodeInput);
        processScannedBarcode(barcodeInput.trim());
        lastProcessedBarcode.current = barcodeInput.trim();
        lastProcessedTime.current = Date.now();
      } else {
        console.log('Enter key pressed (scanner input), skipping to avoid duplicate');
        isScannerInput.current = false; // Reset the flag
      }
    } else if (e.key === 'Escape') {
      setBarcodeInput('');
      setStatus('Ready to scan');
      barcodeInputRef.current?.focus();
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
          <div>
            <label htmlFor="quantity" className="block text-sm font-medium text-gray-700 mb-2">
              Quantity
            </label>
            <input
              id="quantity"
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full px-4 py-3 text-lg border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              disabled={isProcessing}
            />
          </div>
        </div>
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
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Qty</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {scannedBarcodes.map((item, index) => (
                  <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="px-4 py-3 text-sm text-gray-500">{item.timestamp}</td>
                    <td className="px-4 py-3 text-sm font-mono">{item.barcode}</td>
                    <td className="px-4 py-3 text-sm font-medium">{item.product?.name || 'Unknown'}</td>
                    <td className="px-4 py-3 text-sm">{item.quantity}</td>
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
          <li>Adjust the quantity using the Quantity input field</li>
          <li>Test products in the database: 4792081013692, 1234567890123, 9876543210987</li>
        </ul>
      </div>
    </div>
  );
};

export default BarcodeTestScreen;