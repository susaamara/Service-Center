import React, { useState, useEffect, useRef } from 'react';
import { get } from '../utils/api';
import { formatCurrency } from '../utils/currency';
import { useSettings } from '../context/SettingsContext';
import GlassCard from './common/GlassCard';
import './ProductSearchModal.css';

const ITEMS_PER_PAGE = 10;

const ProductSearchModal = ({ isOpen, onClose, onAddProduct, quantity = 1 }) => {
  const { settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState('');
  const [products, setProducts] = useState([]);
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const searchInputRef = useRef(null);

  const totalPages = Math.max(1, Math.ceil((filteredProducts.length || 0) / ITEMS_PER_PAGE));
  const startIdx = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedProducts = filteredProducts.slice(startIdx, startIdx + ITEMS_PER_PAGE);

  // Load products when modal opens
  useEffect(() => {
    if (isOpen) {
      // Focus search input when modal opens
      searchInputRef.current?.focus();

      // Load all products
      loadProducts();
    }
  }, [isOpen]);

  // Load products from API
  const loadProducts = async () => {
    setLoading(true);
    try {
      const result = await get('/products');
      if (result.success) {
        setProducts(result.data || []);
        setFilteredProducts(result.data || []);
      } else {
        console.error('Error loading products:', result.message);
        setProducts([]);
        setFilteredProducts([]);
      }
    } catch (error) {
      console.error('Error loading products:', error);
      setProducts([]);
      setFilteredProducts([]);
    } finally {
      setLoading(false);
    }
  };

  // Filter products based on search term (name, barcode, SKU)
  useEffect(() => {
    if (searchTerm.trim() === '') {
      setFilteredProducts(products);
    } else {
      const term = searchTerm.toLowerCase();
      const filtered = products.filter(product =>
        product.name?.toLowerCase().includes(term) ||
        (product.barcode && product.barcode.toLowerCase().includes(term)) ||
        (product.sku && product.sku.toLowerCase().includes(term))
      );
      setFilteredProducts(filtered);
    }
  }, [searchTerm, products]);

  // Reset selected index and page when products change
  useEffect(() => {
    setCurrentPage(1);
    if (filteredProducts.length > 0) {
      setSelectedIndex(0);
      setSelectedProduct(filteredProducts[0]);
    } else {
      setSelectedIndex(-1);
      setSelectedProduct(null);
    }
  }, [filteredProducts]);

  // Keep selectedProduct in sync with selectedIndex; move to correct page when selection changes
  useEffect(() => {
    if (selectedIndex >= 0 && selectedIndex < filteredProducts.length) {
      setSelectedProduct(filteredProducts[selectedIndex]);
      setCurrentPage(p => {
        const pageForIndex = Math.floor(selectedIndex / ITEMS_PER_PAGE) + 1;
        return pageForIndex;
      });
    } else {
      setSelectedProduct(null);
    }
  }, [selectedIndex, filteredProducts]);

  // Handle keyboard events in modal (close only on Esc; select does not close)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filteredProducts.length === 0) return;
        setSelectedIndex(prev => (prev + 1) % filteredProducts.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filteredProducts.length === 0) return;
        setSelectedIndex(prev => (prev - 1 + filteredProducts.length) % filteredProducts.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (selectedIndex >= 0 && filteredProducts[selectedIndex]) {
          onAddProduct(filteredProducts[selectedIndex], quantity);
        } else if (searchTerm.trim() !== '' && filteredProducts.length > 0) {
          onAddProduct(filteredProducts[0], quantity);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isOpen, onClose, onAddProduct, filteredProducts, selectedIndex, quantity, searchTerm]);

  if (!isOpen) return null;

  return (
    <div className="product-search-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="product-search-modal" onClick={e => e.stopPropagation()}>
        <div className="product-search-header">
          <div className="product-search-title">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            Search products
          </div>
          <button type="button" onClick={onClose} className="product-search-close" aria-label="Close">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="product-search-body">
          <div className="product-search-input-wrap">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Type name, barcode or SKU..."
              className="product-search-input"
              autoFocus
            />
          </div>

          {loading ? (
            <div className="product-search-loading">
              <div className="product-search-spinner" />
            </div>
          ) : (
            <GlassCard className="product-search-table-wrap" style={{ padding: 0, overflow: 'hidden', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              {filteredProducts.length === 0 ? (
                <div className="product-search-empty">
                  <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="product-search-empty-text">No products found</span>
                </div>
              ) : (
                <table className="product-search-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>SKU</th>
                      <th>Barcode</th>
                      <th style={{ textAlign: 'right' }}>Price</th>
                      <th style={{ textAlign: 'center' }}>Stock</th>
                      <th style={{ textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedProducts.map((product, idx) => {
                      const globalIndex = startIdx + idx;
                      const isLow = (product.inventory?.quantity ?? 0) <= (product.minStockLevel || 0);
                      return (
                        <tr
                          key={product.id}
                          className={selectedIndex === globalIndex ? 'selected' : ''}
                          onClick={() => setSelectedIndex(globalIndex)}
                          onDoubleClick={() => onAddProduct(product, quantity)}
                        >
                          <td>
                            <div className="product-search-product-cell">
                              <div className="product-search-thumb">
                                {product.image ? (
                                  <img
                                    src={product.image.startsWith('http') ? product.image : `/uploads/${product.image}`}
                                    alt=""
                                    onError={(e) => { e.target.style.display = 'none'; if (e.target.nextSibling) e.target.nextSibling.style.display = 'block'; }}
                                  />
                                ) : null}
                                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ display: product.image ? 'none' : 'block' }}>
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                                </svg>
                              </div>
                              <span className="product-search-name">{product.name}</span>
                            </div>
                          </td>
                          <td className="product-search-muted">{product.sku || '–'}</td>
                          <td className="product-search-muted" style={{ fontFamily: 'monospace' }}>{product.barcode || '–'}</td>
                          <td className="product-search-price">
                            {formatCurrency(Number(product.sellingPrice || product.selling_price || 0), settings?.currency || 'USD')}
                          </td>
                          <td className={`product-search-stock ${isLow ? 'low' : 'ok'}`}>
                            {product.inventory?.quantity ?? '0'}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="product-search-select-btn"
                              onClick={(e) => { e.stopPropagation(); onAddProduct(product, quantity); }}
                            >
                              Select
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </GlassCard>
          )}
        </div>

        {filteredProducts.length > ITEMS_PER_PAGE && (
          <div className="product-search-pagination">
            <button type="button" className="product-search-page-btn" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage <= 1}>
              Prev
            </button>
            <span className="product-search-page-info">Page {currentPage} of {totalPages}</span>
            <button type="button" className="product-search-page-btn" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage >= totalPages}>
              Next
            </button>
          </div>
        )}

        <div className="product-search-footer">
          <button type="button" onClick={onClose} className="product-search-btn product-search-btn-cancel">
            Cancel (Esc)
          </button>
          <button
            type="button"
            onClick={() => { if (selectedProduct) onAddProduct(selectedProduct, quantity); }}
            disabled={!selectedProduct}
            className="product-search-btn product-search-btn-add"
          >
            Add selected (Enter)
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductSearchModal;