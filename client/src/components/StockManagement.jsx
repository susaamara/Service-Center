import React, { useState, useEffect } from 'react';
import { get } from '../utils/api';
import useVirtualScroll from '../hooks/useVirtualScroll';
import useSmartSearch from '../hooks/useSmartSearch';
import GlassCard from './common/GlassCard';
import Skeleton from './common/Skeleton';
import '../styles/antigravity.css';

// Import child components for extended functionality
import SupplierManagement from './SupplierManagement';
import GRNManagement from './GRNManagement';
import BatchTracking from './BatchTracking';
import StockAdjustment from './StockAdjustment';

// Debug logging to ensure components are loaded
console.log('StockManagement components loaded:', {
  SupplierManagement: typeof SupplierManagement,
  GRNManagement: typeof GRNManagement,
  BatchTracking: typeof BatchTracking,
  StockAdjustment: typeof StockAdjustment
});

const StockManagement = () => {
  const [activeTab, setActiveTab] = useState('inventory');
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);

  // 1. Fetch Logic
  useEffect(() => {
    const fetchInventory = async () => {
      setLoading(true);
      // Simulating "Camera Panning" delay for effect if desired, but sticking to performance
      try {
        const res = await get('/v1/inventory'); // Mapped to /api/inventory in api.js
        if (res.success) {
          setInventory(res.data);
        }
      } catch (err) {
        console.error("Inventory Fetch Error", err);
      } finally {
        setLoading(false);
      }
    };

    if (activeTab === 'inventory') {
      fetchInventory();
    }
  }, [activeTab]);

  // 2. Smart Search
  const { query, setQuery, filteredItems } = useSmartSearch(inventory, ['productName', 'barcode']);

  // Flatten data for virtual scroll if needed, or ensure data structure matches
  const items = filteredItems.map(item => ({
    ...item,
    productName: item.product?.name || 'Unknown',
    category: item.product?.category?.name || 'Uncategorized',
    barcode: item.product?.barcode || 'N/A',
    price: parseFloat(item.product?.sellingPrice || 0),
    stock: item.quantity || 0
  }));

  // 3. Virtual Scroll
  const { containerRef, onScroll, totalHeight, visibleItems } = useVirtualScroll(items, 60, 600); // 60px height

  const tabs = [
    { id: 'inventory', label: 'Live Inventory', icon: '📦' },
    { id: 'suppliers', label: 'Suppliers', icon: '🏢' },
    { id: 'grn', label: 'GRN Inflow', icon: '📥' },
    { id: 'batches', label: 'Batch Tracking', icon: '🏷️' },
    { id: 'adjustments', label: 'Adjustments', icon: '⚖️' },
  ];

  return (
    <div className="fluid-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h1 className="header-title" style={{ fontSize: '2.5rem', color: 'var(--text-main)' }}>Inventory Command</h1>

        <div className="glass-panel" style={{ padding: '0.5rem', display: 'flex', gap: '0.5rem', borderRadius: '12px' }}>
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background: activeTab === tab.id ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === tab.id ? 'var(--text-inverse)' : 'var(--text-muted)',
                border: 'none',
                padding: '0.5rem 1rem',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: '600',
                transition: 'all 0.3s ease'
              }}
            >
              <span style={{ marginRight: '8px' }}>{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'inventory' && (
        <div className="animate-fade-in">
          {/* Search Bar */}
          <GlassCard style={{ marginBottom: '2rem', padding: '1rem' }} tiltEffect={true}>
            <input
              type="text"
              className="glass-input"
              placeholder="Smart Search: Type to filter 100k+ SKUs..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ fontSize: '1.2rem' }}
            />
          </GlassCard>

          {/* Inventory Grid / Virtual List */}
          <GlassCard style={{ height: '650px', padding: 0, overflow: 'hidden', position: 'relative' }}>
            <div className="glass-panel" style={{
              display: 'grid',
              gridTemplateColumns: '2fr 1.5fr 1.5fr 1fr 1fr 1fr',
              padding: '1rem',
              borderBottom: '1px solid var(--glass-border)',
              fontWeight: 'bold',
              color: 'var(--text-muted)',
              borderRadius: '16px 16px 0 0'
            }}>
              <span>Product Name</span>
              <span>Category</span>
              <span>Barcode</span>
              <span>Price</span>
              <span>Stock Level</span>
              <span>Status</span>
            </div>

            {loading ? (
              <div style={{ padding: '1rem' }}>
                {[...Array(8)].map((_, i) => (
                  <Skeleton key={i} height="50px" style={{ marginBottom: '10px' }} />
                ))}
              </div>
            ) : (
              <div
                ref={containerRef}
                onScroll={onScroll}
                style={{ height: '600px', overflowY: 'auto', position: 'relative' }}
              >
                <div style={{ height: `${totalHeight}px`, position: 'relative' }}>
                  {visibleItems.map(item => (
                    <div
                      key={item.virtualIndex}
                      style={{
                        ...item.style,
                        display: 'grid',
                        gridTemplateColumns: '2fr 1.5fr 1.5fr 1fr 1fr 1fr',
                        alignItems: 'center',
                        padding: '0 1rem',
                        borderBottom: '1px solid var(--border-light)',
                        transition: 'background 0.2s'
                      }}
                      className="inventory-row"
                    >
                      <span style={{ fontWeight: '500', color: 'var(--text-main)' }}>{item.productName}</span>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{item.category}</span>
                      <span style={{ fontFamily: 'monospace', color: 'var(--text-muted)' }}>{item.barcode}</span>
                      <span style={{ color: 'var(--accent-success)' }}>${(item.price || 0).toFixed(2)}</span>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>{item.stock}</span>
                        {item.stock < 10 && (
                          <span style={{
                            fontSize: '0.7rem',
                            padding: '2px 6px',
                            background: 'var(--danger-subtle)',
                            color: 'var(--accent-danger)',
                            borderRadius: '4px',
                            border: '1px solid var(--border-medium)'
                          }}>LOW</span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <span style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          background: item.stock > 0 ? 'var(--accent-success)' : 'var(--accent-danger)',
                          boxShadow: item.stock > 0 ? '0 0 10px var(--accent-success)' : 'none'
                        }} />
                        <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                          {item.stock > 0 ? 'In Stock' : 'Out of Stock'}
                        </span>
                      </div>
                    </div>
                  ))}

                  {visibleItems.length === 0 && (
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No items match your search.
                    </div>
                  )}
                </div>
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {activeTab === 'suppliers' && (
        <div>
          <h2 style={{ color: 'var(--text-main)', marginBottom: '1rem' }}>Supplier Management</h2>
          <SupplierManagement />
        </div>
      )}
      {activeTab === 'grn' && (
        <div>
          <h2 style={{ color: 'var(--text-main)', marginBottom: '1rem' }}>GRN Management</h2>
          <GRNManagement />
        </div>
      )}
      {activeTab === 'batches' && (
        <div>
          <h2 style={{ color: 'var(--text-main)', marginBottom: '1rem' }}>Batch Tracking</h2>
          <BatchTracking />
        </div>
      )}
      {activeTab === 'adjustments' && (
        <div>
          <h2 style={{ color: 'var(--text-main)', marginBottom: '1rem' }}>Stock Adjustments</h2>
          <StockAdjustment />
        </div>
      )}
    </div>
  );
};

export default StockManagement;