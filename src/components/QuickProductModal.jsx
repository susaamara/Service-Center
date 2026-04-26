import React, { useState, useEffect, useRef, useCallback } from 'react';

const QuickProductModal = ({ isOpen, onClose, onAddProduct, quantity = 1 }) => {
  const [settings, setSettings] = useState({ currency: '$' }); // Default currency
  const [product, setProduct] = useState({
    name: '',
    sellingPrice: '',
    costPrice: '',
    barcode: '',
    categoryId: '',
    quantity: '',
    discountPercentage: '',
    discountFixedPrice: '',
    sku: ''  // Added SKU field
  });
  const [errors, setErrors] = useState({});
  const nameInputRef = useRef(null);
  const discountPercentageRef = useRef(null);
  const discountFixedPriceRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [isPrinting, setIsPrinting] = useState(false); // State for print status

  // Load categories and settings when modal opens
  useEffect(() => {
    const loadData = async () => {
      try {
        // Load categories
        const categoriesResponse = await fetch('/api/categories', {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        });
        const categoriesResult = await categoriesResponse.json();
        if (categoriesResult.success) {
          setCategories(categoriesResult.data || []);
        }

        // Load settings
        const settingsResponse = await fetch('/api/settings', {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        });
        const settingsResult = await settingsResponse.json();
        if (settingsResult.success) {
          setSettings(settingsResult.data);
        }
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };

    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  // Focus first input when modal opens
  useEffect(() => {
    if (isOpen) {
      nameInputRef.current?.focus();
    }
  }, [isOpen]);

  // Handle keyboard events in modal
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'Enter') {
        handleAddProduct();
      } else if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        discountPercentageRef.current?.focus();
      } else if (e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        discountFixedPriceRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isOpen, onClose, product]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setProduct(prev => ({
      ...prev,
      [name]: value
    }));
    
    // Clear error when user types
    if (errors[name]) {
      setErrors(prev => ({
        ...prev,
        [name]: ''
      }));
    }
  };

  // Validation function for product
  const validateProduct = (productData) => {
    const newErrors = {};
    
    if (!productData.name.trim()) {
      newErrors.name = 'Product name is required';
    }
    
    if (!productData.sellingPrice || isNaN(productData.sellingPrice) || parseFloat(productData.sellingPrice) <= 0) {
      newErrors.sellingPrice = 'Valid selling price is required';
    }
    
    return newErrors;
  };

  const handleAddProduct = useCallback(async () => {
    const validationErrors = validateProduct(product);
    if (Object.keys(validationErrors).length === 0) {
      try {
        console.log('Starting product creation process...');

        // Check if token exists
        const token = localStorage.getItem('token');
        if (!token) {
          console.error('No authentication token found');
          alert('Authentication required. Please log in again.');
          return;
        }

        // Prepare product data
        // Handle categoryId properly - only include if it's a valid positive integer
        let categoryIdValue = null;
        if (product.categoryId && product.categoryId !== '' && !isNaN(parseInt(product.categoryId))) {
          const parsedCategoryId = parseInt(product.categoryId);
          if (parsedCategoryId > 0) {
            categoryIdValue = parsedCategoryId;
          }
        }

        const productData = {
          ...product,
          ...(categoryIdValue ? { categoryId: categoryIdValue } : {}),
          sellingPrice: parseFloat(product.sellingPrice),
          costPrice: product.costPrice && product.costPrice !== '' ? parseFloat(product.costPrice) : null,
          quantity: product.quantity && product.quantity !== '' ? parseInt(product.quantity) : 0,
          discountPercentage: product.discountPercentage && product.discountPercentage !== '' ? parseFloat(product.discountPercentage) : null,
          discountFixedPrice: product.discountFixedPrice && product.discountFixedPrice !== '' ? parseFloat(product.discountFixedPrice) : null,
          sku: product.sku // Add SKU to the product data
        };

        console.log('Product data prepared:', productData);

        // If the product has a barcode, use the create-with-barcode endpoint
        let response;
        let result;

        if (productData.barcode || isPrinting) {
          console.log('Creating product with barcode...');
          // Use the create-with-barcode endpoint which will generate the barcode image
          if (isPrinting) {
            // If user wants to print, use the create-with-barcode-and-print endpoint
            response = await fetch('/api/products/create-with-barcode-and-print', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify(productData)
            });
          } else {
            // Just create with barcode
            response = await fetch('/api/products/create-with-barcode', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify(productData)
            });
          }
        } else {
          console.log('Creating product without barcode...');
          // If no barcode needed, use the regular endpoint
          response = await fetch('/api/products', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(productData)
          });
        }

        console.log('API Response status:', response.status);

        // Check if response is OK
        if (!response.ok) {
          const errorText = await response.text();
          console.error('API Error:', response.status, errorText);
          alert(`Failed to create product: ${response.status} - ${errorText}`);
          return;
        }

        result = await response.json();
        console.log('API Response data:', result);

        if (result.success) {
          // Call the parent function with the created product
          onAddProduct({
            ...result.data,
            quantity: quantity
          });

          // Show success message
          if (isPrinting && result.printSuccess) {
            alert('Product created successfully with barcode and printed!');
          } else if (isPrinting) {
            alert('Product created successfully with barcode, but print failed. Check printer connection.');
          } else {
            alert('Product created successfully!');
          }
        } else {
          console.error('API returned failure:', result.message);
          alert(result.message || 'Failed to create product');
          return;
        }

        // Reset form
        setProduct({ name: '', sellingPrice: '', costPrice: '', barcode: '', categoryId: '', quantity: '', discountPercentage: '', discountFixedPrice: '', sku: '' });
        setIsPrinting(false); // Reset print state
        onClose();
      } catch (error) {
        console.error('Error creating product:', error);
        alert('Error creating product: ' + error.message);
      }
    }
  }, [product, onAddProduct, quantity, onClose, isPrinting]);

  const handlePrintToggle = () => {
    setIsPrinting(!isPrinting);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-4xl overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex justify-between items-center bg-gradient-to-r from-green-500 to-emerald-600 text-white">
          <div className="flex items-center gap-3">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            <h3 className="text-xl font-bold">Quick Add Product</h3>
          </div>
          <button
            onClick={onClose}
            className="text-white hover:text-gray-200 focus:outline-none transition-all duration-200"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <div className="p-6">
          <div className="space-y-5">
            <div>
              <label htmlFor="name" className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">
                Product Name <span className="text-red-500">*</span>
              </label>
              <input
                ref={nameInputRef}
                type="text"
                id="name"
                name="name"
                value={product.name}
                onChange={handleInputChange}
                className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all ${
                  errors.name ? 'border-red-500 bg-red-50' : 'border-gray-300 bg-white hover:border-gray-400'
                }`}
                placeholder="e.g. Organic Soda"
              />
              {errors.name && <p className="mt-1 text-sm text-red-600 flex items-center gap-1"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> {errors.name}</p>}
            </div>
            
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">
                SKU (Optional)
              </label>
              <input
                type="text"
                name="sku"
                value={product.sku}
                onChange={handleInputChange}
                className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all bg-white hover:border-gray-400"
                placeholder="e.g. ABC-123"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">
                Selling Price <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 transform -translate-y-1/2 font-bold text-gray-600 text-lg">{settings.currency || '$'}</span>
                <input
                  type="number"
                  name="sellingPrice"
                  value={product.sellingPrice}
                  onChange={handleInputChange}
                  step="0.01"
                  min="0.01"
                  className={`w-full pl-10 pr-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all ${
                    errors.sellingPrice ? 'border-red-500 bg-red-50' : 'border-gray-300 bg-white hover:border-gray-400'
                  }`}
                  placeholder="0.00"
                />
              </div>
              {errors.sellingPrice && <p className="mt-1 text-sm text-red-600 flex items-center gap-1"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> {errors.sellingPrice}</p>}
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Category (Optional)</label>
                <select
                  name="categoryId"
                  value={product.categoryId}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all bg-white hover:border-gray-400"
                  onKeyDown={(e) => {
                    // Allow arrow key navigation in the select dropdown
                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                      // Let the default behavior handle the selection
                      return;
                    }
                  }}
                >
                  <option value="">Select Category</option>
                  {categories.map(category => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Quantity (Optional)</label>
                <div className="relative">
                  <input
                    type="number"
                    name="quantity"
                    value={product.quantity}
                    onChange={handleInputChange}
                    min="0"
                    className={`w-full px-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all ${
                      errors.quantity ? 'border-red-500 bg-red-50' : 'border-gray-300 bg-white hover:border-gray-400'
                    }`}
                    placeholder="0"
                  />
                </div>
                {errors.quantity && <p className="mt-1 text-sm text-red-600 flex items-center gap-1"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> {errors.quantity}</p>}
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Cost Price (Optional)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 transform -translate-y-1/2 font-bold text-gray-600 text-lg">{settings.currency || '$'}</span>
                <input
                  type="number"
                  name="costPrice"
                  value={product.costPrice}
                  onChange={handleInputChange}
                  step="0.01"
                  min="0"
                  className={`w-full pl-10 pr-4 py-3 border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all ${
                    errors.costPrice ? 'border-red-500 bg-red-50' : 'border-gray-300 bg-white hover:border-gray-400'
                  }`}
                  placeholder="0.00"
                />
              </div>
              {errors.costPrice && <p className="mt-1 text-sm text-red-600 flex items-center gap-1"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> {errors.costPrice}</p>}
            </div>
            
            <div className="p-4 bg-blue-50 rounded-lg border border-blue-100">
              <h4 className="font-bold text-blue-800 mb-3 text-sm uppercase tracking-wide">Discount Configuration (Optional)</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
                <div>
                  <label className="block text-xs font-bold text-blue-700 mb-1">Discount Percentage (%) <span className="text-[10px] text-blue-500">[ALT+P]</span></label>
                  <input
                    ref={discountPercentageRef}
                    type="number"
                    name="discountPercentage"
                    value={product.discountPercentage}
                    onChange={(e) => {
                      handleInputChange(e);
                      if (e.target.value) setProduct(prev => ({ ...prev, discountFixedPrice: '' }));
                    }}
                    min="0"
                    max="100"
                    className="w-full px-3 py-2 border border-blue-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                    placeholder="0%"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-blue-700 mb-1">Fixed Discount Amount ({settings.currency || '$'}) <span className="text-[10px] text-blue-500">[ALT+F]</span></label>
                  <input
                    ref={discountFixedPriceRef}
                    type="number"
                    name="discountFixedPrice"
                    value={product.discountFixedPrice}
                    onChange={(e) => {
                      handleInputChange(e);
                      if (e.target.value) setProduct(prev => ({ ...prev, discountPercentage: '' }));
                    }}
                    min="0"
                    className="w-full px-3 py-2 border border-blue-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="flex justify-between items-center p-3 bg-white rounded-md border border-blue-200">
                <span className="font-semibold text-blue-700">Final Selling Price:</span>
                <span className="text-xl font-bold text-emerald-600">
                  {settings.currency || '$'}{(() => {
                    const price = parseFloat(product.sellingPrice) || 0;
                    if (product.discountFixedPrice) {
                      return Math.max(0, price - parseFloat(product.discountFixedPrice)).toFixed(2);
                    }
                    if (product.discountPercentage) {
                      return Math.max(0, price * (1 - parseFloat(product.discountPercentage) / 100)).toFixed(2);
                    }
                    return price.toFixed(2);
                  })()}
                </span>
              </div>
            </div>

            {/* Moved barcode field to the end */}
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 uppercase tracking-wide">Barcode (Optional)</label>
              <input
                type="text"
                name="barcode"
                value={product.barcode}
                onChange={handleInputChange}
                className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all bg-white hover:border-gray-400"
                placeholder="Scan or enter manually"
              />
            </div>
          </div>
        </div>
        
        <div className="p-4 border-t border-gray-200 flex flex-col sm:flex-row justify-between items-center gap-3 bg-gray-50">
          <div className="flex items-center">
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isPrinting}
                onChange={handlePrintToggle}
                className="mr-2 h-5 w-5 text-emerald-600 focus:ring-emerald-500 border-gray-300 rounded"
              />
              <span className="text-sm font-medium text-gray-700">Print Barcode Label</span>
            </label>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-bold text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-500 transition-all uppercase tracking-wide"
            >
              Cancel (ESC)
            </button>
            <button
              onClick={handleAddProduct}
              className="px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-green-500 to-emerald-600 rounded-lg hover:from-green-600 hover:to-emerald-700 focus:outline-none focus:ring-2 focus:ring-green-500 transition-all uppercase tracking-wide shadow-md"
            >
              Create Product (ENTER)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuickProductModal;