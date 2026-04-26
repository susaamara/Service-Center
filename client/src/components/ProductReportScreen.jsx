import React, { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import { get } from '../utils/api';
import { formatCurrency } from '../utils/currency';
import GlassCard from './common/GlassCard';
import '../styles/antigravity.css';

const ProductReportScreen = () => {
  const { settings } = useSettings();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({
    category: '',
    lowStock: false,
    sortBy: 'name',
    sortOrder: 'asc'
  });
  const [categories, setCategories] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, []);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const response = await get('/reports/inventory-summary');
      if (response.success) {
        setProducts(response.data);
      }
    } catch (error) {
      console.error('Error fetching products:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await get('/categories');
      if (response.success) {
        setCategories(response.data);
      }
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  const handleFilterChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFilter(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
    setCurrentPage(1);
  };

  const filteredProducts = products.filter(product => {
    if (filter.category && product.category !== filter.category) {
      return false;
    }
    if (filter.lowStock && product.stockStatus !== 'Low') {
      return false;
    }
    return true;
  }).sort((a, b) => {
    const aValue = a[filter.sortBy];
    const bValue = b[filter.sortBy];
    
    if (filter.sortOrder === 'asc') {
      return aValue > bValue ? 1 : -1;
    } else {
      return aValue < bValue ? 1 : -1;
    }
  });

  // Pagination
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentItems = filteredProducts.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(filteredProducts.length / itemsPerPage);

  const getStatusColor = (status) => {
    switch (status) {
      case 'Low': return '#dc2626';
      case 'Medium': return '#f59e0b';
      case 'Good': return '#16a34a';
      default: return '#6b7280';
    }
  };

  const getStatusBgColor = (status) => {
    switch (status) {
      case 'Low': return '#fee2e2';
      case 'Medium': return '#fef3c7';
      case 'Good': return '#dcfce7';
      default: return '#f3f4f6';
    }
  };

  const exportToExcel = () => {
    if (filteredProducts.length === 0) {
      alert('No data to export.');
      return;
    }
    const headers = ['Product', 'Barcode', 'Category', 'Current Stock', 'Cost Price', 'Selling Price', 'Status', 'Stock Value'];
    const rows = filteredProducts.map(p => [
      (p.name || '').replace(/"/g, '""'),
      (p.barcode || 'No barcode').replace(/"/g, '""'),
      (p.category || 'Uncategorized').replace(/"/g, '""'),
      p.currentStock ?? 0,
      p.costPrice ?? 0,
      p.sellingPrice ?? 0,
      (p.stockStatus || '').replace(/"/g, '""'),
      (p.currentStock || 0) * (p.costPrice || 0)
    ]);
    const escapeCsv = (val) => `"${String(val).replace(/"/g, '""')}"`;
    const csvContent = [
      headers.map(escapeCsv).join(','),
      ...rows.map(r => r.map(escapeCsv).join(','))
    ].join('\n');
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `product_inventory_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <div>Loading product report...</div>
      </div>
    );
  }

  return (
    <div className="fluid-container">
      <header style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 className="header-title" style={{ fontSize: '3rem', lineHeight: '1' }}>
            Product Inventory Report
          </h1>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>
            Detailed analysis of product inventory levels and stock status
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            onClick={exportToExcel}
            disabled={filteredProducts.length === 0}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.5rem 1rem',
              border: '1px solid var(--border-light)',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--bg-card)',
              color: 'var(--text-main)',
              cursor: filteredProducts.length === 0 ? 'not-allowed' : 'pointer',
              fontWeight: '600',
              fontSize: '0.875rem'
            }}
            title="Export to Excel (CSV)"
          >
            <svg style={{ width: '18px', height: '18px' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Export to Excel
          </button>
          <span style={{ width: '8px', height: '8px', background: 'var(--accent-success)', borderRadius: '50%', boxShadow: '0 0 10px var(--accent-success)' }}></span>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: 'bold' }}>LIVE DATA</span>
        </div>
      </header>

      {/* Filter Section */}
      <GlassCard style={{ marginBottom: '2rem', padding: '1.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600', color: 'var(--text-main)' }}>
                Category
              </label>
              <select
                name="category"
                value={filter.category}
                onChange={handleFilterChange}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-light)',
                  backgroundColor: 'var(--bg-main)'
                }}
              >
                <option value="">All Categories</option>
                {categories.map(cat => (
                  <option key={cat.id} value={cat.name}>{cat.name}</option>
                ))}
              </select>
            </div>
            
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600', color: 'var(--text-main)' }}>
                Sort By
              </label>
              <select
                name="sortBy"
                value={filter.sortBy}
                onChange={handleFilterChange}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-light)',
                  backgroundColor: 'var(--bg-main)'
                }}
              >
                <option value="name">Name</option>
                <option value="currentStock">Stock Level</option>
                <option value="sellingPrice">Selling Price</option>
                <option value="stockStatus">Stock Status</option>
              </select>
            </div>
            
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '600', color: 'var(--text-main)' }}>
                Sort Order
              </label>
              <select
                name="sortOrder"
                value={filter.sortOrder}
                onChange={handleFilterChange}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-light)',
                  backgroundColor: 'var(--bg-main)'
                }}
              >
                <option value="asc">Ascending</option>
                <option value="desc">Descending</option>
              </select>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  name="lowStock"
                  checked={filter.lowStock}
                  onChange={handleFilterChange}
                />
                <span style={{ fontWeight: '600', color: 'var(--text-main)' }}>Low Stock Only</span>
              </label>
            </div>
          </div>
      </GlassCard>

      {/* Summary Cards */}
      <div className="bento-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <GlassCard tiltEffect={true} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--primary)' }}>
            {filteredProducts.length}
          </div>
          <div style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Total Products</div>
        </GlassCard>
        
        <GlassCard tiltEffect={true} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: '800', color: '#dc2626' }}>
            {filteredProducts.filter(p => p.stockStatus === 'Low').length}
          </div>
          <div style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Low Stock Items</div>
        </GlassCard>
        
        <GlassCard tiltEffect={true} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--success)' }}>
            {filteredProducts.filter(p => p.stockStatus === 'Good').length}
          </div>
          <div style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Well Stocked</div>
        </GlassCard>
        
        <GlassCard tiltEffect={true} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-main)' }}>
            {formatCurrency(
              filteredProducts.reduce((sum, p) => sum + (p.currentStock * (p.costPrice || 0)), 0),
              settings.currency || 'USD'
            )}
          </div>
          <div style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Total Stock Value</div>
        </GlassCard>
      </div>

      {/* Summary Cards */}
      <div className="bento-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <GlassCard tiltEffect={true} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--primary)' }}>
            {filteredProducts.length}
          </div>
          <div style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Total Products</div>
        </GlassCard>
        
        <GlassCard tiltEffect={true} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: '800', color: '#dc2626' }}>
            {filteredProducts.filter(p => p.stockStatus === 'Low').length}
          </div>
          <div style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Low Stock Items</div>
        </GlassCard>
        
        <GlassCard tiltEffect={true} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: '800', color: 'var(--success)' }}>
            {filteredProducts.filter(p => p.stockStatus === 'Good').length}
          </div>
          <div style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Well Stocked</div>
        </GlassCard>
        
        <GlassCard tiltEffect={true} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-main)' }}>
            {formatCurrency(
              filteredProducts.reduce((sum, p) => sum + (p.currentStock * (p.costPrice || 0)), 0),
              settings.currency || 'USD'
            )}
          </div>
          <div style={{ color: 'var(--text-muted)', fontWeight: '600' }}>Total Stock Value</div>
        </GlassCard>
      </div>

      {/* Products Table */}
      <GlassCard style={{ overflow: 'hidden' }}>
        <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-light)' }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-main)' }}>
            Product Details ({filteredProducts.length} items)
          </h2>
        </div>
        
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--bg-main)' }}>
                <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>Product</th>
                <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>Category</th>
                <th style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>Current Stock</th>
                <th style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>Cost Price</th>
                <th style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>Selling Price</th>
                <th style={{ padding: '1rem', textAlign: 'center', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>Status</th>
                <th style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', color: 'var(--text-main)', borderBottom: '2px solid var(--border-light)' }}>Stock Value</th>
              </tr>
            </thead>
            <tbody>
              {currentItems.map((product, index) => (
                <tr 
                  key={product.id} 
                  style={{ 
                    backgroundColor: index % 2 === 0 ? 'var(--bg-main)' : 'var(--bg-card)',
                    borderBottom: '1px solid var(--border-light)'
                  }}
                >
                  <td style={{ padding: '1rem' }}>
                    <div>
                      <div style={{ fontWeight: '600', color: 'var(--text-main)' }}>{product.name}</div>
                      <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>{product.barcode || 'No barcode'}</div>
                    </div>
                  </td>
                  <td style={{ padding: '1rem', color: 'var(--text-main)' }}>{product.category || 'Uncategorized'}</td>
                  <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '600', color: 'var(--text-main)' }}>
                    {product.currentStock}
                  </td>
                  <td style={{ padding: '1rem', textAlign: 'right', color: 'var(--text-main)' }}>
                    {formatCurrency(product.costPrice || 0, settings.currency || 'USD')}
                  </td>
                  <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', color: 'var(--primary)' }}>
                    {formatCurrency(product.sellingPrice || 0, settings.currency || 'USD')}
                  </td>
                  <td style={{ padding: '1rem', textAlign: 'center' }}>
                    <span style={{
                      padding: '0.25rem 0.75rem',
                      borderRadius: 'var(--radius-full)',
                      fontSize: '0.75rem',
                      fontWeight: '700',
                      backgroundColor: getStatusBgColor(product.stockStatus),
                      color: getStatusColor(product.stockStatus)
                    }}>
                      {product.stockStatus}
                    </span>
                  </td>
                  <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '600', color: 'var(--text-main)' }}>
                    {formatCurrency(
                      product.currentStock * (product.costPrice || 0),
                      settings.currency || 'USD'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {/* Pagination */}
        {totalPages > 1 && (
          <div style={{ 
            padding: '1rem', 
            borderTop: '1px solid var(--border-light)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            <button
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              style={{
                padding: '0.5rem 1rem',
                border: '1px solid var(--border-light)',
                backgroundColor: currentPage === 1 ? 'var(--bg-main)' : 'var(--bg-card)',
                color: currentPage === 1 ? 'var(--text-muted)' : 'var(--text-main)',
                borderRadius: 'var(--radius-md)',
                cursor: currentPage === 1 ? 'not-allowed' : 'pointer'
              }}
            >
              Previous
            </button>
            
            <span style={{ margin: '0 1rem', color: 'var(--text-main)' }}>
              Page {currentPage} of {totalPages}
            </span>
            
            <button
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
              style={{
                padding: '0.5rem 1rem',
                border: '1px solid var(--border-light)',
                backgroundColor: currentPage === totalPages ? 'var(--bg-main)' : 'var(--bg-card)',
                color: currentPage === totalPages ? 'var(--text-muted)' : 'var(--text-main)',
                borderRadius: 'var(--radius-md)',
                cursor: currentPage === totalPages ? 'not-allowed' : 'pointer'
              }}
            >
              Next
            </button>
          </div>
        )}
      </GlassCard>
    </div>
  );
};

export default ProductReportScreen;