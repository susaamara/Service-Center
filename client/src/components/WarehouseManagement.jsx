import React, { useState, useEffect, useCallback } from 'react';
import { get, post, put, del } from '../utils/api';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import DataActionsShortcutsBar from './common/DataActionsShortcutsBar';
import ProductSearchModal from './ProductSearchModal';

const WarehouseManagement = () => {
  const { t } = useTranslation();
  const { canDelete } = useAuth();
  const [warehouses, setWarehouses] = useState([]);
  const [activeTab, setActiveTab] = useState('warehouses');
  const [openDialog, setOpenDialog] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [formData, setFormData] = useState({
    name: '',
    location: '',
    type: 'Store',
    parentId: ''
  });
  const [alert, setAlert] = useState({ show: false, message: '', severity: 'success' });
  
  // Stock Tab State
  const [selectedWarehouseForStock, setSelectedWarehouseForStock] = useState('');
  const [warehouseStock, setWarehouseStock] = useState([]);
  const [loadingStock, setLoadingStock] = useState(false);
  const [lowStockFilter, setLowStockFilter] = useState(false);

  // Transfer Tab State
  const [transferData, setTransferData] = useState({
    sourceWarehouseId: '',
    destinationWarehouseId: '',
    items: [],
    notes: ''
  });
  const [isProductSearchOpen, setIsProductSearchOpen] = useState(false);

  useEffect(() => {
    fetchWarehouses();
  }, []);

  useEffect(() => {
    if (activeTab === 'stock' && selectedWarehouseForStock) {
      fetchWarehouseStock(selectedWarehouseForStock);
    }
  }, [activeTab, selectedWarehouseForStock, lowStockFilter]);

  const fetchWarehouses = async () => {
    try {
      const response = await get('/warehouses');
      if (response.success) {
        setWarehouses(response.data);
      }
    } catch (error) {
      console.error('Error fetching warehouses:', error);
      showAlert(t('messages.networkError'), 'error');
    }
  };

  const fetchWarehouseStock = async (warehouseId) => {
    setLoadingStock(true);
    try {
      const url = lowStockFilter
        ? `/warehouses/${warehouseId}/stock?lowStock=true`
        : `/warehouses/${warehouseId}/stock`;
      const response = await get(url);
      if (response.success) {
        setWarehouseStock(response.data);
      }
    } catch (error) {
      console.error('Error fetching stock:', error);
      showAlert('Failed to fetch stock', 'error');
    } finally {
      setLoadingStock(false);
    }
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (transferData.items.length === 0) {
      showAlert('Please add items to transfer', 'error');
      return;
    }
    if (transferData.sourceWarehouseId === transferData.destinationWarehouseId) {
      showAlert('Source and destination warehouses cannot be the same', 'error');
      return;
    }

    try {
      const response = await post('/warehouses/transfer', transferData);
      if (response.success) {
        showAlert('Transfer successful');
        setTransferData({
          sourceWarehouseId: '',
          destinationWarehouseId: '',
          items: [],
          notes: ''
        });
      } else {
        showAlert(response.message || 'Transfer failed', 'error');
      }
    } catch (error) {
      console.error('Transfer error:', error);
      showAlert('Transfer failed', 'error');
    }
  };

  const handleAddProductToTransfer = (product) => {
    // Check if product already exists in transfer items
    const existingItemIndex = transferData.items.findIndex(item => item.productId === product.id);
    
    if (existingItemIndex >= 0) {
      showAlert('Product already added to transfer list', 'warning');
      return;
    }

    const newItem = {
      productId: product.id,
      productName: product.name,
      barcode: product.barcode,
      quantity: 1,
      batchId: null // Default to null, user can select batch if needed (future feature)
    };

    setTransferData(prev => ({
      ...prev,
      items: [...prev.items, newItem]
    }));
    setIsProductSearchOpen(false);
  };

  const handleRemoveTransferItem = (index) => {
    setTransferData(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };

  const handleTransferItemChange = (index, field, value) => {
    const newItems = [...transferData.items];
    newItems[index][field] = value;
    setTransferData(prev => ({ ...prev, items: newItems }));
  };

  const showAlert = (message, severity = 'success') => {
    setAlert({ show: true, message, severity });
    setTimeout(() => setAlert({ show: false, message: '', severity: 'success' }), 5000);
  };

  const handleOpenDialog = (warehouse = null) => {
    if (warehouse) {
      setEditingWarehouse(warehouse);
      setFormData({
        name: warehouse.name,
        location: warehouse.location || '',
        type: warehouse.type || 'Store',
        parentId: warehouse.parentId || ''
      });
    } else {
      setEditingWarehouse(null);
      setFormData({
        name: '',
        location: '',
        type: 'Store',
        parentId: ''
      });
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingWarehouse(null);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      let response;
      if (editingWarehouse) {
        response = await put(`/warehouses/${editingWarehouse.id}`, formData);
      } else {
        response = await post('/warehouses', formData);
      }

      if (response.success) {
        showAlert(t('messages.saveSuccess'));
        handleCloseDialog();
        fetchWarehouses();
      } else {
        showAlert(response.message || 'Operation failed', 'error');
      }
    } catch (error) {
      console.error('Error saving warehouse:', error);
      showAlert(t('messages.saveError'), 'error');
    }
  };

  const roots = warehouses.filter(w => !w.parentId);
  const flatWarehouses = roots.flatMap(w => [w, ...(w.subWarehouses || [])]).concat(warehouses.filter(w => w.parentId && !warehouses.find(p => p.id === w.parentId)));
  const selectedWarehouse = selectedIndex >= 0 && selectedIndex < flatWarehouses.length ? flatWarehouses[selectedIndex] : null;

  useEffect(() => {
    const onKey = (e) => {
      const target = e.target;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT') return;
      if (openDialog) { if (e.key === 'Escape') handleCloseDialog(); return; }
      if (activeTab !== 'warehouses' || flatWarehouses.length === 0) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIndex(prev => Math.min(prev + 1, flatWarehouses.length - 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIndex(prev => Math.max(prev - 1, 0)); }
      else if (e.key === 'Enter' || e.key.toLowerCase() === 'v' || e.key.toLowerCase() === 'e') {
        e.preventDefault();
        if (selectedWarehouse) handleOpenDialog(selectedWarehouse);
      } else if (e.key === 'Delete' && canDelete && selectedWarehouse) {
        e.preventDefault();
        handleDelete(selectedWarehouse.id);
      } else if (e.key === 'Escape') setSelectedIndex(-1);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [activeTab, flatWarehouses, selectedIndex, selectedWarehouse, openDialog, canDelete]);

  const handleDelete = async (id) => {
    if (!window.confirm(t('messages.confirmDelete'))) return;
    try {
      const response = await del(`/warehouses/${id}`);
      if (response.success) {
        showAlert(t('messages.deleteSuccess'));
        fetchWarehouses();
      } else {
        showAlert(response.message || 'Delete failed', 'error');
      }
    } catch (error) {
      console.error('Error deleting warehouse:', error);
      showAlert(t('messages.deleteError'), 'error');
    }
  };

  return (
    <div className="warehouse-management">
      {alert.show && (
        <div className={`alert alert-${alert.severity}`}>
          {alert.message}
          <button onClick={() => setAlert({ show: false, message: '', severity: 'success' })}>×</button>
        </div>
      )}

      <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <h2 style={{ margin: 0 }}>{t('warehouse.title') || 'Warehouse Management'}</h2>
          <div className="tabs" style={{ display: 'flex', gap: '5px' }}>
            <button
              className={`btn ${activeTab === 'warehouses' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setActiveTab('warehouses')}
              style={{ borderRadius: '20px', padding: '5px 15px' }}
            >
              {t('warehouse.warehouses') || 'Warehouses'}
            </button>
            <button
              className={`btn ${activeTab === 'transfers' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setActiveTab('transfers')}
              style={{ borderRadius: '20px', padding: '5px 15px' }}
            >
              {t('warehouse.transfers') || 'Stock Transfers'}
            </button>
            <button
              className={`btn ${activeTab === 'stock' ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setActiveTab('stock')}
              style={{ borderRadius: '20px', padding: '5px 15px' }}
            >
              {t('warehouse.stockReport') || 'Stock by Warehouse'}
            </button>
          </div>
        </div>

        {activeTab === 'warehouses' && (
          <>
          <DataActionsShortcutsBar showDelete={canDelete} />
          <button data-pos-action="add-new" className="btn btn-primary" onClick={() => handleOpenDialog()}>
            {t('warehouse.add') || 'Add Warehouse'} <kbd>F8</kbd>
          </button>
          </>
        )}
      </div>

      <div className="table-container">
        {activeTab === 'warehouses' && (
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('common.name')}</th>
                <th>{t('common.location')}</th>
                <th>{t('common.type')}</th>
                <th>{t('warehouse.parent')}</th>
                <th>{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {roots.map((warehouse, rootIdx) => {
                const flatIdx = flatWarehouses.findIndex(f => f.id === warehouse.id);
                const isRootSelected = flatIdx === selectedIndex;
                return (
                <React.Fragment key={warehouse.id}>
                  <tr onClick={() => setSelectedIndex(flatIdx)} style={{ backgroundColor: isRootSelected ? 'var(--primary-subtle)' : 'transparent', cursor: 'pointer' }}>
                    <td><strong>{warehouse.name}</strong></td>
                    <td>{warehouse.location || '-'}</td>
                    <td>{warehouse.type}</td>
                    <td>-</td>
                    <td>
                      <button className="btn btn-sm btn-outline-primary" onClick={() => handleOpenDialog(warehouse)} style={{ marginRight: '5px' }} title="V/E">
                        {t('common.edit')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>E</kbd>
                      </button>
                      {canDelete && <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(warehouse.id)} title="Del">
                        {t('common.delete')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>Del</kbd>
                      </button>}
                    </td>
                  </tr>
                  {warehouse.subWarehouses && warehouse.subWarehouses.map((sub, subIdx) => {
                    const subFlatIdx = flatWarehouses.findIndex(f => f.id === sub.id);
                    const isSubSelected = subFlatIdx === selectedIndex;
                    return (
                    <tr key={sub.id} onClick={() => setSelectedIndex(subFlatIdx)} style={{ backgroundColor: isSubSelected ? 'var(--primary-subtle)' : 'var(--secondary)', cursor: 'pointer' }}>
                      <td style={{ paddingLeft: '24px' }}>↳ {sub.name}</td>
                      <td>{sub.location || '-'}</td>
                      <td>{sub.type}</td>
                      <td>{warehouse.name}</td>
                      <td>
                        <button className="btn btn-sm btn-outline-primary" onClick={() => handleOpenDialog(sub)} style={{ marginRight: '5px' }} title="V/E">
                          {t('common.edit')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>E</kbd>
                        </button>
                        {canDelete && <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(sub.id)} title="Del">
                          {t('common.delete')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>Del</kbd>
                        </button>}
                      </td>
                    </tr>
                  );})}
                </React.Fragment>
              );})}
              {warehouses.filter(w => w.parentId && !warehouses.find(p => p.id === w.parentId)).map(orphan => {
                const orphanIdx = flatWarehouses.findIndex(f => f.id === orphan.id);
                const isOrphanSelected = orphanIdx === selectedIndex;
                return (
                <tr key={orphan.id} onClick={() => setSelectedIndex(orphanIdx)} style={{ backgroundColor: isOrphanSelected ? 'var(--primary-subtle)' : 'transparent', cursor: 'pointer' }}>
                  <td>{orphan.name}</td>
                  <td>{orphan.location || '-'}</td>
                  <td>{orphan.type}</td>
                  <td>{orphan.parentWarehouse?.name || '-'}</td>
                  <td>
                    <button className="btn btn-sm btn-outline-primary" onClick={() => handleOpenDialog(orphan)} style={{ marginRight: '5px' }} title="V/E">
                      {t('common.edit')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>E</kbd>
                    </button>
                    {canDelete && <button className="btn btn-sm btn-outline-danger" onClick={() => handleDelete(orphan.id)} title="Del">
                      {t('common.delete')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>Del</kbd>
                    </button>}
                  </td>
                </tr>
              );})}
              {warehouses.length === 0 && (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '20px' }}>
                    {t('messages.noData') || 'No warehouses found'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'transfers' && (
          <div className="transfer-form-container">
            <div className="card" style={{ padding: '20px', backgroundColor: 'var(--bg-card)', borderRadius: '8px', boxShadow: 'var(--shadow-md)' }}>
              <h3>{t('warehouse.newTransfer') || 'New Stock Transfer'}</h3>
              <div className="row" style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
                <div className="col-md-6" style={{ flex: 1 }}>
                  <label>{t('warehouse.source') || 'Source Warehouse'}</label>
                  <select
                    className="form-control"
                    value={transferData.sourceWarehouseId}
                    onChange={(e) => setTransferData({ ...transferData, sourceWarehouseId: e.target.value })}
                    style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-light)' }}
                  >
                    <option value="">{t('warehouse.selectSource') || 'Select Source'}</option>
                    {warehouses.map(w => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6" style={{ flex: 1 }}>
                  <label>{t('warehouse.destination') || 'Destination Warehouse'}</label>
                  <select
                    className="form-control"
                    value={transferData.destinationWarehouseId}
                    onChange={(e) => setTransferData({ ...transferData, destinationWarehouseId: e.target.value })}
                    style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-light)' }}
                  >
                    <option value="">{t('warehouse.selectDestination') || 'Select Destination'}</option>
                    {warehouses.map(w => (
                      <option key={w.id} value={w.id} disabled={w.id === parseInt(transferData.sourceWarehouseId)}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="items-section">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <h4>{t('common.items') || 'Items'}</h4>
                  <button
                    className="btn btn-outline-primary"
                    onClick={() => setIsProductSearchOpen(true)}
                    disabled={!transferData.sourceWarehouseId}
                  >
                    + {t('common.addItem') || 'Add Item'}
                  </button>
                </div>
                
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{t('common.product')}</th>
                      <th>{t('common.quantity')}</th>
                      <th>{t('common.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transferData.items.map((item, index) => (
                      <tr key={index}>
                        <td>{item.productName} ({item.barcode})</td>
                        <td>
                          <input
                            type="number"
                            min="0.001"
                            step="0.001"
                            value={item.quantity}
                            onChange={(e) => handleTransferItemChange(index, 'quantity', e.target.value)}
                            style={{ width: '100px', padding: '5px' }}
                          />
                        </td>
                        <td>
                          <button
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => handleRemoveTransferItem(index)}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                    {transferData.items.length === 0 && (
                      <tr>
                        <td colSpan="3" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                          {t('messages.noItems') || 'No items added. Select a source warehouse and add items.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div style={{ marginTop: '20px', textAlign: 'right' }}>
                <button
                  className="btn btn-primary"
                  onClick={handleTransferSubmit}
                  disabled={transferData.items.length === 0 || !transferData.sourceWarehouseId || !transferData.destinationWarehouseId}
                >
                  {t('warehouse.confirmTransfer') || 'Confirm Transfer'} <kbd>F10</kbd>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'stock' && (
           <div className="stock-view">
             <div className="filters" style={{ marginBottom: '20px', display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
              <label>{t('warehouse.filterByWarehouse') || 'Filter by Warehouse'}:</label>
              <select
                value={selectedWarehouseForStock}
                onChange={(e) => setSelectedWarehouseForStock(e.target.value)}
                className="form-control"
                style={{ maxWidth: '300px', padding: '8px', borderRadius: '4px' }}
              >
                <option value="">{t('warehouse.select') || 'Select Warehouse'}</option>
                {warehouses.map(w => (
                  <option key={w.id} value={w.id}>{w.parentWarehouse ? `↳ ` : ''}{w.name} {w.location ? `(${w.location})` : ''}</option>
                ))}
              </select>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="checkbox"
                  checked={lowStockFilter}
                  onChange={(e) => setLowStockFilter(e.target.checked)}
                />
                {t('warehouse.lowStockAlerts') || 'Low Stock Only'}
              </label>
            </div>

            {loadingStock ? (
              <div style={{ textAlign: 'center', padding: '20px' }}>{t('common.loading') || 'Loading...'}</div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t('common.product')}</th>
                    <th>{t('common.batch')}</th>
                    <th>{t('common.quantity')}</th>
                  </tr>
                </thead>
                <tbody>
                  {warehouseStock.map(stock => {
                    const isLowStock = parseFloat(stock.quantity) <= (parseFloat(stock.product?.minStockLevel) || 0);
                    return (
                      <tr key={stock.id} style={isLowStock ? { backgroundColor: 'var(--danger-subtle)' } : {}}>
                        <td>
                          {stock.product?.name} ({stock.product?.barcode})
                          {isLowStock && (
                            <span 
                              className="badge badge-danger" 
                              style={{ 
                                marginLeft: '10px', 
                                fontSize: '0.7em', 
                                padding: '2px 6px', 
                                borderRadius: '4px', 
                                backgroundColor: 'var(--danger)', 
                                color: 'var(--text-inverse)' 
                              }}
                            >
                              {t('common.lowStock') || 'Low Stock'}
                            </span>
                          )}
                        </td>
                        <td>{stock.batch ? stock.batch.batchNumber : '-'}</td>
                        <td style={{ fontWeight: 'bold', color: stock.quantity <= 0 ? 'var(--danger)' : 'var(--success)' }}>
                          {stock.quantity}
                        </td>
                      </tr>
                    );
                  })}
                  {warehouseStock.length === 0 && selectedWarehouseForStock && (
                    <tr>
                      <td colSpan="3" style={{ textAlign: 'center', padding: '20px' }}>
                        {t('messages.noData') || 'No stock found for this warehouse'}
                      </td>
                    </tr>
                  )}
                  {!selectedWarehouseForStock && (
                    <tr>
                      <td colSpan="3" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>
                        {t('warehouse.selectToViewStock') || 'Select a warehouse to view stock'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
           </div>
        )}
      </div>

      {isProductSearchOpen && (
        <ProductSearchModal
          isOpen={isProductSearchOpen}
          onClose={() => setIsProductSearchOpen(false)}
          onAddProduct={handleAddProductToTransfer}
          quantity={1}
        />
      )}

      {openDialog && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>{editingWarehouse ? (t('warehouse.edit') || 'Edit Warehouse') : (t('warehouse.add') || 'Add Warehouse')}</h3>
              <button className="modal-close" onClick={handleCloseDialog}>×</button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleSubmit}>
                <div className="form-group">
                  <label>{t('common.name')} *</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>{t('common.location')}</label>
                  <input
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleInputChange}
                  />
                </div>
                <div className="form-group">
                  <label>{t('common.type')}</label>
                  <select
                    name="type"
                    value={formData.type}
                    onChange={handleInputChange}
                  >
                    <option value="Store">Store</option>
                    <option value="Shop">Shop</option>
                    <option value="Warehouse">Warehouse</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>{t('warehouse.parent')}</label>
                  <select
                    name="parentId"
                    value={formData.parentId}
                    onChange={handleInputChange}
                  >
                    <option value="">{t('common.none')}</option>
                    {warehouses
                      .filter(w => w.id !== editingWarehouse?.id) // Prevent self-parenting
                      .map(w => (
                        <option key={w.id} value={w.id}>{w.name}</option>
                      ))}
                  </select>
                </div>
                <div className="modal-footer">
                  <button type="button" data-pos-action="cancel" className="btn btn-secondary" onClick={handleCloseDialog}>
                    {t('common.close')} <kbd>Esc</kbd>
                  </button>
                  <button type="submit" data-pos-action="save" className="btn btn-primary">
                    {t('common.save')} <kbd>F10</kbd>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WarehouseManagement;
