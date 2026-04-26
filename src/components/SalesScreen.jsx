import React, { useState, useEffect, useRef } from 'react';
import { useSalesState } from '../context/SalesContext';
import ProductSearchModal from './ProductSearchModal';
import QuickProductModal from './QuickProductModal';
import EditRowModal from './EditRowModal';
import ReceiptPrinter from './ReceiptPrinter';
import { registerPOSShortcuts, initPOSKeyboardHandler, destroyPOSKeyboardHandler } from '../utils/keyboardHandler';

const SalesScreen = () => {
  const {
    cart,
    total,
    discount,
    netTotal,
    tax,
    addProduct,
    removeItem,
    updateItemQuantity,
    updateItemPrice,
    updateItemDiscount,
    clearCart,
    setCurrentUser,
    completeSale: completeCurrentSale
  } = useSalesState();

  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isQuickProductModalOpen, setIsQuickProductModalOpen] = useState(false);
  const [isEditRowModalOpen, setIsEditRowModalOpen] = useState(false);
  const [isReceiptPrinting, setIsReceiptPrinting] = useState(false);
  const [selectedRowIndex, setSelectedRowIndex] = useState(null);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [focusedRow, setFocusedRow] = useState(-1); // -1 means no row is focused
  const barcodeInputRef = useRef(null);

  // Focus barcode input on component mount
  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  // Set default user ID when component mounts
  useEffect(() => {
    // Set default user ID to 1 (which we know exists from our script)
    // This ensures the sale completion uses a valid user ID
    setCurrentUser(1);
  }, []);

  // Handle barcode scanning - detect when full barcode is entered
  const [lastBarcodeInput, setLastBarcodeInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  
  useEffect(() => {
    // Check if input has changed and is a complete barcode
    if (barcodeInput.length >= 8 && barcodeInput !== lastBarcodeInput && !isProcessing) {
      // Clear any existing timeout
      if (window.barcodeTimeout) {
        clearTimeout(window.barcodeTimeout);
      }
      
      // Set a new timeout to process the barcode
      window.barcodeTimeout = setTimeout(() => {
        // Only process if the input hasn't changed since the timeout was set
        if (barcodeInput === document.querySelector('.barcode-input')?.value && !isProcessing) {
          console.log('Processing barcode automatically:', barcodeInput);
          handleBarcodeAutoSubmit();
        }
      }, 100); // Reduced to 100ms for faster response
      
      setLastBarcodeInput(barcodeInput);
    }
    
    // Cleanup function for the effect
    return () => {
      if (window.barcodeTimeout) {
        clearTimeout(window.barcodeTimeout);
      }
    };
  }, [barcodeInput, lastBarcodeInput, isProcessing]);

  // Auto-submit barcode when detected as complete
  const handleBarcodeAutoSubmit = async (barcodeValue = null) => {
    const valueToUse = barcodeValue || barcodeInput;
    if (valueToUse.trim() && valueToUse.length >= 8) {
      setIsProcessing(true);
      await addProductByBarcode(valueToUse.trim());
      setBarcodeInput('');
      barcodeInputRef.current?.focus(); // Refocus after processing
      setIsProcessing(false);
    }
  };

  // Handle manual form submission (when Enter is pressed in form)
  const handleBarcodeSubmit = (e) => {
    e.preventDefault();
    if (barcodeInput.trim()) {
      addProductByBarcode(barcodeInput.trim());
      setBarcodeInput('');
      barcodeInputRef.current?.focus(); // Refocus after processing
    }
  };

  // Add product by barcode
  const addProductByBarcode = async (barcode) => {
    try {
      // In a real app, this would call an API to get product details
      console.log('Searching for product with barcode:', barcode);
      const product = await fetchProductByBarcode(barcode);
      if (product) {
        console.log('Found product:', product);
        addProduct({
          id: product.id,
          name: product.name,
          price: product.sellingPrice,
          barcode: product.barcode,
          image: product.image || null
        });
        console.log('Product added to cart');
      } else {
        // Product not found, potentially open quick product modal
        console.log('Product not found:', barcode);
        alert('Product not found. Use F8 to add a quick product.');
      }
    } catch (error) {
      console.error('Error adding product by barcode:', error);
      alert('Error adding product: ' + error.message);
    }
  };

  // Fetch product by barcode from API
  const fetchProductByBarcode = async (barcode) => {
    try {
      console.log('Making API call for barcode:', barcode);
      const response = await fetch(`/api/products/barcode/${barcode}`);
      console.log('API response status:', response.status);
      if (response.ok) {
        const result = await response.json();
        console.log('API response data:', result);
        return result.data; // Extract product from data property
      } else {
        console.log('API returned non-OK status:', response.status);
        return null;
      }
    } catch (error) {
      console.error('Error fetching product by barcode:', error);
      throw error;
    }
  };

  // Complete sale and trigger receipt printing
  const completeSale = async () => {
    const result = await completeCurrentSale();
    if (result) {
      // If sale completed successfully, update receipt data and trigger printing
      setCurrentSaleData({
        receiptNumber: result.data.transactionId,
        date: new Date().toLocaleString(),
        cashier: result.data.user ? `${result.data.user.firstName} ${result.data.user.lastName}` : "Cashier",
        items: result.data.items.map(item => ({
          ...item.product,
          quantity: item.quantity,
          price: item.unitPrice,
          discount: item.discountAmount
        })),
        total: result.data.netAmount,
        tax: result.data.taxAmount,
        paymentMethod: result.data.paymentMethod,
        tenderedAmount: result.data.netAmount,
        change: 0
      });
      setIsReceiptPrinting(true);
    }
  };

  // Handle receipt printing completion
  const handleReceiptPrintComplete = () => {
    setIsReceiptPrinting(false);
    clearCart(); // Clear cart after printing
  };

  // Initialize keyboard shortcuts
  useEffect(() => {
    // Initialize the keyboard handler
    const keyboardHandler = initPOSKeyboardHandler();

    // Register POS-specific shortcuts with actual component functions
    registerPOSShortcuts({
      searchProduct: () => setIsSearchModalOpen(true),
      editRow: () => {
        if (focusedRow >= 0 && focusedRow < cart.length) {
          setSelectedRowIndex(focusedRow);
          setIsEditRowModalOpen(true);
        }
      },
      addQuickProduct: () => setIsQuickProductModalOpen(true),
      completeSale: completeSale,
      clearTransaction: () => {
        clearCart();
        setFocusedRow(-1);
      },
      navigateUp: () => {
        if (cart.length > 0) {
          setFocusedRow(prev => Math.max(-1, prev - 1));
        }
      },
      navigateDown: () => {
        if (cart.length > 0) {
          setFocusedRow(prev => Math.min(cart.length - 1, prev + 1));
        }
      },
      confirmSelection: () => {
        if (focusedRow >= 0 && focusedRow < cart.length) {
          setSelectedRowIndex(focusedRow);
          setIsEditRowModalOpen(true);
        } else {
          // Otherwise focus the barcode input
          barcodeInputRef.current?.focus();
        }
      },
      increaseQuantity: () => {
        if (focusedRow >= 0 && focusedRow < cart.length) {
          updateItemQuantity(cart[focusedRow].id, cart[focusedRow].quantity + 1);
        }
      },
      decreaseQuantity: () => {
        if (focusedRow >= 0 && focusedRow < cart.length) {
          if (cart[focusedRow].quantity > 1) {
            updateItemQuantity(cart[focusedRow].id, cart[focusedRow].quantity - 1);
          } else {
            removeItem(cart[focusedRow].id);
            setFocusedRow(prev => Math.max(-1, prev - 1));
          }
        }
      },
      focusScanner: () => barcodeInputRef.current?.focus()
    });

    return () => {
      // Clean up keyboard handler on component unmount
      destroyPOSKeyboardHandler();
    };
  }, [cart, focusedRow, addProduct, removeItem, updateItemQuantity, clearCart, completeSale]);

  // Handle row click for selection
  const handleRowClick = (index) => {
    setFocusedRow(index);
  };

  // Handle adding a product from search modal
  const handleAddProductFromSearch = (product) => {
    addProduct({
      id: product.id,
      name: product.name,
      price: product.sellingPrice,
      barcode: product.barcode,
      image: product.image || null
    });
    setIsSearchModalOpen(false);
  };

  // Handle adding a quick product
  const handleAddQuickProduct = (product) => {
    addProduct({
      id: `quick-${Date.now()}`,
      name: product.name,
      price: parseFloat(product.price),
      barcode: `quick-${Date.now()}`,
      isQuickProduct: true
    });
    setIsQuickProductModalOpen(false);
  };

  // Handle updating an item in the cart
  const handleUpdateCartItem = (field, value) => {
    if (selectedRowIndex !== null && cart[selectedRowIndex]) {
      const item = cart[selectedRowIndex];
      switch (field) {
        case 'quantity':
          updateItemQuantity(item.id, parseInt(value));
          break;
        case 'price':
          updateItemPrice(item.id, parseFloat(value));
          break;
        case 'discount':
          updateItemDiscount(item.id, parseFloat(value));
          break;
        default:
          break;
      }
      setIsEditRowModalOpen(false);
      setSelectedRowIndex(null);
    }
  };

  // Business information for receipts
  const businessInfo = {
    name: "Your Business Name",
    address: "123 Business St, City, State 12345",
    phone: "(555) 123-4567"
  };

  // Sale data for receipt (will be updated when receipt printing is triggered)
  const [currentSaleData, setCurrentSaleData] = useState({
    receiptNumber: `POS-${Date.now()}`,
    date: new Date().toLocaleString(),
    cashier: "Cashier 1",
    items: cart,
    total: netTotal,
    tax: tax,
    paymentMethod: "CASH",
    tenderedAmount: netTotal, // For demo purposes
    change: 0 // For demo purposes
  });

  return (
    <div className="flex flex-col h-screen bg-gray-50 p-4">
      {/* Header */}
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-gray-800">Point of Sale</h1>
        <p className="text-gray-600">Keyboard-Only Navigation Enabled</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 flex-grow">
        {/* Left Panel - Barcode Scanner and Product Search */}
        <div className="lg:col-span-1 space-y-6">
          {/* Barcode Input */}
          <div className="bg-white p-4 rounded-lg shadow">
            <h2 className="text-lg font-semibold mb-3">Scan Item</h2>
            <form onSubmit={handleBarcodeSubmit} className="flex flex-col space-y-3">
              <input
                ref={barcodeInputRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => {
                  const newValue = e.target.value;
                  setBarcodeInput(newValue);
                  console.log('Barcode input changed to:', newValue);
                  
                  // Check if we have a complete barcode and process it immediately
                  if (newValue.length >= 8 && !isProcessing) {
                    // Clear any existing timeout
                    if (window.barcodeTimeout) {
                      clearTimeout(window.barcodeTimeout);
                    }
                    
                    // Set a short timeout to process the barcode
                    window.barcodeTimeout = setTimeout(() => {
                      if (newValue.length >= 8 && !isProcessing) {
                        console.log('Detected complete barcode, processing automatically:', newValue);
                        // Call the same function that handles auto-submission
                        handleBarcodeAutoSubmit(newValue);
                      }
                    }, 100); // Slightly longer delay to ensure input is complete
                  }
                }}
                placeholder="Scan barcode or type manually"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 barcode-input"
                autoFocus
                onKeyDown={(e) => {
                  // Handle Enter key to submit the form programmatically
                  if (e.key === 'Enter' && barcodeInput.trim()) {
                    console.log('Enter key pressed, submitting form');
                    // Trigger form submission by calling the same function as the form
                    handleBarcodeSubmit(e);
                  }
                }}
              />
              <button
                type="submit"
                className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                Add Item
              </button>
            </form>
            <div className="mt-4 text-sm text-gray-600">
              <p><strong>Shortcuts:</strong></p>
              <p>F2: Search Product | F4: Edit Row | F8: Quick Product | F10: Complete Sale</p>
              <p>+/-: Adjust Quantity | ESC: Clear Transaction</p>
            </div>
          </div>

          {/* Cart Summary */}
          <div className="bg-white p-4 rounded-lg shadow">
            <h2 className="text-lg font-semibold mb-3">Transaction Summary</h2>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span>Items:</span>
                <span>{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>
              </div>
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>${total.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Discount:</span>
                <span>-${discount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Tax:</span>
                <span>${tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-lg border-t pt-2">
                <span>Total:</span>
                <span>${netTotal.toFixed(2)}</span>
              </div>
            </div>
            <button
              onClick={completeSale}
              className="w-full mt-4 bg-green-600 text-white py-3 px-4 rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 text-lg font-semibold"
            >
              Complete Sale (F10)
            </button>
          </div>
        </div>

        {/* Right Panel - Cart */}
        <div className="lg:col-span-3">
          <div className="bg-white rounded-lg shadow overflow-hidden flex flex-col h-full">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-xl font-semibold">Current Transaction</h2>
            </div>
            <div className="overflow-y-auto flex-grow">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-gray-500">
                  <p>No items in cart. Scan a barcode to begin.</p>
                </div>
              ) : (
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Product
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Price
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Qty
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Discount
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Subtotal
                      </th>
                      <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {cart.map((item, index) => (
                      <tr 
                        key={`${item.id}-${index}`} 
                        className={`cursor-pointer hover:bg-gray-50 ${focusedRow === index ? 'bg-blue-100' : ''}`}
                        onClick={() => handleRowClick(index)}
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">{item.name}</div>
                          {item.barcode && (
                            <div className="text-sm text-gray-500">{item.barcode}</div>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          ${item.price.toFixed(2)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {item.quantity}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          ${item.discount?.toFixed(2) || '0.00'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          ${(item.quantity * item.price - (item.discount || 0)).toFixed(2)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedRowIndex(index);
                              setIsEditRowModalOpen(true);
                            }}
                            className="text-blue-600 hover:text-blue-900 mr-3"
                          >
                            Edit
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              removeItem(item.id);
                              if (focusedRow === index) {
                                setFocusedRow(prev => Math.max(-1, prev - 1));
                              }
                            }}
                            className="text-red-600 hover:text-red-900"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      {isSearchModalOpen && (
        <ProductSearchModal 
          isOpen={isSearchModalOpen} 
          onClose={() => setIsSearchModalOpen(false)} 
          onAddProduct={handleAddProductFromSearch}
        />
      )}

      {isQuickProductModalOpen && (
        <QuickProductModal 
          isOpen={isQuickProductModalOpen} 
          onClose={() => setIsQuickProductModalOpen(false)} 
          onAddProduct={handleAddQuickProduct}
        />
      )}

      {isEditRowModalOpen && selectedRowIndex !== null && (
        <EditRowModal 
          isOpen={isEditRowModalOpen} 
          onClose={() => {
            setIsEditRowModalOpen(false);
            setSelectedRowIndex(null);
          }}
          item={cart[selectedRowIndex]}
          onUpdate={handleUpdateCartItem}
        />
      )}

      {/* Receipt Printer - Hidden until printing is triggered */}
      {isReceiptPrinting && (
        <div style={{ display: 'none' }}>
          <ReceiptPrinter 
            saleData={currentSaleData}
            businessInfo={businessInfo}
            isPrinting={isReceiptPrinting}
            onPrintComplete={handleReceiptPrintComplete}
          />
        </div>
      )}
    </div>
  );
};

export default SalesScreen;