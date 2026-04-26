import React, { useState, useEffect } from 'react';
import { get, post, put, del } from '../utils/api';
import { formatCurrency } from '../utils/currency';
import { useSettings } from '../context/SettingsContext';

const GRNManagement = () => {
  const { settings } = useSettings();
  const [grns, setGrns] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  // const [loading, setLoading] = useState(true); // TODO: Implement loading indicator
  const [openDialog, setOpenDialog] = useState(false);
  const [viewDialog, setViewDialog] = useState(false);
  const [editingGRN, setEditingGRN] = useState(null);
  const [viewingGRN, setViewingGRN] = useState(null);
  const [alert, setAlert] = useState({ show: false, message: '', severity: 'success' });
  const [formData, setFormData] = useState({
    supplierId: '',
    purchaseOrderId: '',
    items: [{ productId: '', quantityReceived: '', unitCost: '' }],
    notes: '',
    invoiceNumber: '',
    deliveryNote: ''
  });

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchData = async () => {
    try {
      const [grnResponse, supplierResponse, productResponse] = await Promise.all([
        get('/grns'),
        get('/suppliers'),
        get('/products')
      ]);

      setGrns(grnResponse.success ? (grnResponse.data || []) : []);
      setSuppliers(supplierResponse.success ? (supplierResponse.data || []) : []);
      setProducts(productResponse.success ? (productResponse.data || []) : []);

      if (!supplierResponse.success || !productResponse.success) {
        const errorMsg = [];
        if (!supplierResponse.success) errorMsg.push('suppliers');
        if (!productResponse.success) errorMsg.push('products');
        showAlert(`Error loading ${errorMsg.join(' and ')}`, 'error');
      }
    } catch (error) {
      console.error('Data fetch error:', error);
      showAlert('Network error fetching data', 'error');
      setGrns([]);
      setSuppliers([]);
      setProducts([]);
    }
  };

  const showAlert = (message, severity = 'success') => {
    setAlert({ show: true, message, severity });
    setTimeout(() => setAlert({ show: false, message: '', severity: 'success' }), 5000);
  };

  // Helper function to safely convert values to numbers
  const toNumber = (value, defaultValue = 0) => {
    if (value === null || value === undefined) return defaultValue;
    const num = parseFloat(value);
    return isNaN(num) ? defaultValue : num;
  };

  const toInteger = (value, defaultValue = 0) => {
    if (value === null || value === undefined) return defaultValue;
    const num = parseInt(value, 10);
    return isNaN(num) ? defaultValue : num;
  };


  const handleOpenDialog = () => {
    setFormData({
      supplierId: '',
      purchaseOrderId: '',
      items: [{ productId: '', quantityReceived: '', unitCost: '' }],
      notes: '',
      invoiceNumber: '',
      deliveryNote: ''
    });
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingGRN(null);
  };

  const handleViewGRN = async (grn) => {
    try {
      // Fetch full GRN details with items
      const response = await get(`/grns/${grn.id}`);
      if (response.success) {
        setViewingGRN(response.data);
        setViewDialog(true);
      } else {
        showAlert('Error fetching GRN details', 'error');
      }
    } catch (error) {
      console.error('View GRN error:', error);
      showAlert('Error fetching GRN details', 'error');
    }
  };

  const handleEditGRN = async (grn) => {
    if (grn.status === 'cancelled') {
      showAlert('Cannot edit cancelled GRN', 'error');
      return;
    }

    try {
      // Fetch full GRN details for editing
      const response = await get(`/grns/${grn.id}`);
      if (response.success) {
        const fullGRN = response.data;
        setEditingGRN(fullGRN);

        // Pre-populate form data
        setFormData({
          supplierId: fullGRN.supplierId || '',
          purchaseOrderId: fullGRN.purchaseOrderId || '',
          items: fullGRN.items?.map(item => ({
            productId: item.productId || '',
            quantityReceived: item.quantityReceived || '',
            unitCost: item.unitCost || '',
            batchNumber: item.batchNumber || '',
            expiryDate: item.expiryDate || '',
            remarks: item.remarks || ''
          })) || [{ productId: '', quantityReceived: '', unitCost: '' }],
          notes: fullGRN.notes || '',
          invoiceNumber: fullGRN.invoiceNumber || '',
          deliveryNote: fullGRN.deliveryNote || ''
        });
        setOpenDialog(true);
      } else {
        showAlert('Error fetching GRN details', 'error');
      }
    } catch (error) {
      console.error('Edit GRN error:', error);
      showAlert('Error fetching GRN details', 'error');
    }
  };

  const handleDeleteGRN = async (id) => {
    if (window.confirm('Are you sure you want to cancel this GRN? This will reverse all inventory changes.')) {
      try {
        const response = await del(`/grns/${id}`);
        if (response.success) {
          showAlert('GRN cancelled successfully');
          fetchData();
        } else {
          showAlert(response.message || 'Error cancelling GRN', 'error');
        }
      } catch (error) {
        console.error('Delete GRN error:', error);
        showAlert('Error cancelling GRN', 'error');
      }
    }
  };

  const handleCloseViewDialog = () => {
    setViewDialog(false);
    setViewingGRN(null);
  };

  const handleStatusUpdate = async (grnId, newStatus) => {
    try {
      const response = await put(`/grns/${grnId}`, { status: newStatus });
      if (response.success) {
        showAlert(`GRN status updated to ${newStatus}`);
        handleCloseViewDialog();
        fetchData();
      } else {
        showAlert(response.message || 'Error updating GRN status', 'error');
      }
    } catch (error) {
      console.error('Status update error:', error);
      showAlert('Error updating GRN status', 'error');
    }
  };


  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index][field] = value;
    setFormData(prev => ({ ...prev, items: newItems }));
  };

  const addItem = () => {
    setFormData(prev => ({
      ...prev,
      items: [...prev.items, { productId: '', quantityReceived: '', unitCost: '' }]
    }));
  };

  const removeItem = (index) => {
    const newItems = formData.items.filter((_, i) => i !== index);
    setFormData(prev => ({ ...prev, items: newItems }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      // Validate and format items
      const validItems = formData.items
        .filter(item => item.productId && item.quantityReceived && item.unitCost)
        .map(item => ({
          ...item,
          productId: toNumber(item.productId),
          quantityReceived: toNumber(item.quantityReceived),
          unitCost: toNumber(item.unitCost)
        }));

      if (validItems.length === 0) {
        showAlert('Please add at least one valid item', 'error');
        return;
      }

      const submissionData = {
        ...formData,
        supplierId: toNumber(formData.supplierId),
        items: validItems
      };

      let response;
      if (editingGRN) {
        // Update existing GRN
        response = await put(`/grns/${editingGRN.id}`, submissionData);
        if (response.success) {
          showAlert('GRN updated successfully');
        }
      } else {
        // Create new GRN
        response = await post('/grns', submissionData);
        if (response.success) {
          showAlert('GRN created successfully');
        }
      }

      if (response.success) {
        handleCloseDialog();
        fetchData();
      } else {
        showAlert(response.message || `Error ${editingGRN ? 'updating' : 'creating'} GRN`, 'error');
      }
    } catch (error) {
      console.error('GRN submit error:', error);
      showAlert(
        error.response?.data?.message ||
        error.response?.data?.error ||
        `Network error ${editingGRN ? 'updating' : 'creating'} GRN`,
        'error'
      );
    }
  };


  return (
    <div className="grn-management">
      {alert.show && (
        <div className={`alert alert-${alert.severity}`}>
          {alert.message}
          <button onClick={() => setAlert({ show: false, message: '', severity: 'success' })}>×</button>
        </div>
      )}

      <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Goods Received Notes</h2>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            className="btn btn-primary"
            onClick={handleOpenDialog}
          >
            New GRN
          </button>
          <button
            className="btn btn-secondary"
            onClick={fetchData}
            title="Refresh data"
          >
            <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
              <path fillRule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z" />
              <path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z" />
            </svg>
          </button>
        </div>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>GRN Number</th>
              <th>Supplier</th>
              <th>Items</th>
              <th>Quantity</th>
              <th>Total Cost</th>
              <th>Status</th>
              <th>Received Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {grns && grns.length > 0 ? (
              grns.map(grn => (
                <tr key={grn.id}>
                  <td>{grn.id}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                        <path d="M1.5 0h-1a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zm2 0h-1a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zm2 0h-1a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zm2 0h-1a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zm2 0h-1a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zm2 0h-1a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5z" />
                        <path d="M3 2.5a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5v-1zm2 0a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5v-1zm2 0a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5v-1zm2 0a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5v-1zm2 0a.5.5 0 0 1 .5-.5h1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-1a.5.5 0 0 1-.5-.5v-1z" />
                      </svg>
                      {grn.grnNumber}
                    </div>
                  </td>
                  <td>{grn.supplier?.name || 'N/A'}</td>
                  <td>{toInteger(grn.totalItems)}</td>
                  <td>{toInteger(grn.totalQuantity)}</td>
                  <td>{formatCurrency(toNumber(grn.totalCost), settings.currency || 'LKR')}</td>
                  <td>
                    <span className={`badge ${grn.status === 'received' ? 'badge-success' :
                      grn.status === 'pending' ? 'badge-warning' : 'badge-secondary'
                      }`}>
                      {grn.status || 'unknown'}
                    </span>
                  </td>
                  <td>{grn.receivedDate ? new Date(grn.receivedDate).toLocaleDateString() : 'N/A'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => handleViewGRN(grn)}
                        title="View Details"
                      >
                        <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                          <path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8zM8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0 2a5 5 0 1 1 0-10 5 5 0 0 1 0 10z" />
                        </svg>
                      </button>
                      <button
                        className="btn btn-sm btn-outline-warning"
                        onClick={() => handleEditGRN(grn)}
                        title="Edit"
                        disabled={grn.status === 'cancelled'}
                      >
                        <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                          <path d="M15.502 1.94a.5.5 0 0 1 0 .706L14.459 3.69l-2-2L13.502.646a.5.5 0 0 1 .707 0l1.293 1.293zm-1.75 2.456-2-2L4.939 9.21a.5.5 0 0 0-.121.196l-.805 2.414a.25.25 0 0 0 .316.316l2.414-.805a.5.5 0 0 0 .196-.12l6.813-6.814z" />
                          <path fillRule="evenodd" d="M1 13.5A1.5 1.5 0 0 0 2.5 15h11a1.5 1.5 0 0 0 1.5-1.5v-6a.5.5 0 0 0-1 0v6a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5v-11a.5.5 0 0 1 .5-.5H9a.5.5 0 0 0 0-1H2.5A1.5 1.5 0 0 0 1 2.5v11z" />
                        </svg>
                      </button>
                      <button
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleDeleteGRN(grn.id)}
                        title="Delete"
                        disabled={grn.status === 'cancelled'}
                      >
                        <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                          <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z" />
                          <path fillRule="evenodd" d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', padding: '40px', color: '#666' }}>
                  {grns ? (
                    suppliers && suppliers.length > 0
                      ? 'No goods received notes found'
                      : 'No suppliers available - add a supplier first'
                  ) : 'Loading GRNs...'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {openDialog && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '600px' }}>
            <div className="modal-header">
              <h3>{editingGRN ? 'Edit Goods Received Note' : 'Create Goods Received Note'}</h3>
              <button className="modal-close" onClick={handleCloseDialog}>×</button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleSubmit}>
                <div className="form-group">
                  <label>
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16" style={{ marginRight: '6px', verticalAlign: 'middle' }}>
                      <path d="M15 14s1 0 1-1-1-4-5-4-5 3-5 4 1 1 1 1h8zm-7.978-1A.261.261 0 0 1 7 12.996c.001-.264.167-1.03.76-1.72C8.312 10.629 9.282 10 11 10c1.717 0 2.687.63 3.24 1.276.593.69.758 1.457.76 1.72l-.008.002a.274.274 0 0 1-.014.002H7.022zM11 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm3-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM6.936 9.28a5.88 5.88 0 0 0-1.23-.247A7.35 7.35 0 0 0 5 9c-4 0-5 3-5 4 0 .667.333 1 1 1h4.216A2.238 2.238 0 0 1 5 13c0-1.01.377-2.042 1.09-2.904.243-.294.526-.569.846-.816zM4.92 10A5.493 5.493 0 0 0 4 13H1c0-.26.164-1.03.76-1.724.545-.636 1.492-1.256 3.16-1.275zM1.5 5.5a3 3 0 1 1 6 0 3 3 0 0 1-6 0zm3-2a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
                    </svg>
                    Supplier ({suppliers.length} available) *
                  </label>
                  <select
                    name="supplierId"
                    value={formData.supplierId}
                    onChange={handleInputChange}
                    required
                    style={{ fontSize: '0.9rem', fontWeight: '500' }}
                  >
                    <option value="">-- Select Supplier --</option>
                    {suppliers.map(supplier => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.name} {supplier.contactPerson && `(${supplier.contactPerson})`}
                      </option>
                    ))}
                  </select>
                  {suppliers.length === 0 && (
                    <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.75rem', color: 'var(--error)' }}>
                      ⚠️ No suppliers available. Please add a supplier first.
                    </p>
                  )}
                </div>

                <div className="form-group">
                  <label>Purchase Order ID</label>
                  <input
                    type="text"
                    name="purchaseOrderId"
                    value={formData.purchaseOrderId}
                    onChange={handleInputChange}
                  />
                </div>

                <div className="form-group">
                  <label>Invoice Number</label>
                  <input
                    type="text"
                    name="invoiceNumber"
                    value={formData.invoiceNumber}
                    onChange={handleInputChange}
                  />
                </div>

                <div className="form-group">
                  <label>Delivery Note</label>
                  <input
                    type="text"
                    name="deliveryNote"
                    value={formData.deliveryNote}
                    onChange={handleInputChange}
                  />
                </div>

                <div className="form-group">
                  <label>Notes</label>
                  <textarea
                    name="notes"
                    value={formData.notes}
                    onChange={handleInputChange}
                    rows="2"
                  />
                </div>

                <div style={{ marginTop: '24px' }}>
                  <h4>Items</h4>
                  {formData.items.map((item, index) => (
                    <div key={index} style={{ display: 'flex', gap: '16px', marginBottom: '16px', alignItems: 'center' }}>
                      <div style={{ flex: 2 }}>
                        <label>Product</label>
                        <select
                          value={item.productId}
                          onChange={(e) => handleItemChange(index, 'productId', e.target.value)}
                          required
                        >
                          <option value="">Select Product</option>
                          {products.map(product => (
                            <option key={product.id} value={product.id}>
                              {product.name} ({product.barcode})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div style={{ flex: 1 }}>
                        <label>Quantity</label>
                        <input
                          type="number"
                          value={item.quantityReceived}
                          onChange={(e) => handleItemChange(index, 'quantityReceived', e.target.value)}
                          required
                        />
                      </div>
                      <div style={{ flex: 1 }}>
                        <label>Unit Cost</label>
                        <input
                          type="number"
                          step="0.01"
                          value={item.unitCost}
                          onChange={(e) => handleItemChange(index, 'unitCost', e.target.value)}
                          required
                        />
                      </div>
                      {formData.items.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-outline-danger"
                          onClick={() => removeItem(index)}
                          style={{ height: '40px', marginTop: '24px' }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                  <button type="button" className="btn btn-outline-primary" onClick={addItem}>
                    Add Item
                  </button>
                </div>

                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={handleCloseDialog}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    {editingGRN ? 'Update GRN' : 'Create GRN'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* View GRN Dialog */}
      {viewDialog && viewingGRN && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '800px' }}>
            <div className="modal-header">
              <h3>GRN Details - {viewingGRN.grnNumber}</h3>
              <button className="modal-close" onClick={handleCloseViewDialog}>×</button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                <div>
                  <h4>Basic Information</h4>
                  <div className="detail-row">
                    <strong>GRN Number:</strong> {viewingGRN.grnNumber}
                  </div>
                  <div className="detail-row">
                    <strong>Supplier:</strong> {viewingGRN.supplier?.name || 'N/A'}
                  </div>
                  <div className="detail-row">
                    <strong>Status:</strong>
                    <span className={`badge ${viewingGRN.status === 'received' ? 'badge-success' :
                      viewingGRN.status === 'pending' ? 'badge-warning' : 'badge-secondary'
                      }`}>
                      {viewingGRN.status}
                    </span>
                  </div>
                  <div className="detail-row">
                    <strong>Received Date:</strong> {viewingGRN.receivedDate ? new Date(viewingGRN.receivedDate).toLocaleDateString() : 'N/A'}
                  </div>
                </div>
                <div>
                  <h4>Summary</h4>
                  <div className="detail-row">
                    <strong>Total Items:</strong> {toInteger(viewingGRN.totalItems)}
                  </div>
                  <div className="detail-row">
                    <strong>Total Quantity:</strong> {toInteger(viewingGRN.totalQuantity)}
                  </div>
                  <div className="detail-row">
                    <strong>Total Cost:</strong> ${toNumber(viewingGRN.totalCost).toFixed(2)}
                  </div>
                  <div className="detail-row">
                    <strong>Received By:</strong> {viewingGRN.receivedBy?.firstName} {viewingGRN.receivedBy?.lastName}
                  </div>
                </div>
              </div>

              {viewingGRN.invoiceNumber && (
                <div className="detail-row">
                  <strong>Invoice Number:</strong> {viewingGRN.invoiceNumber}
                </div>
              )}

              {viewingGRN.deliveryNote && (
                <div className="detail-row">
                  <strong>Delivery Note:</strong> {viewingGRN.deliveryNote}
                </div>
              )}

              {viewingGRN.notes && (
                <div className="detail-row">
                  <strong>Notes:</strong> {viewingGRN.notes}
                </div>
              )}

              <div style={{ marginTop: '20px' }}>
                <h4>Items ({viewingGRN.items?.length || 0})</h4>
                <div className="table-container">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Quantity</th>
                        <th>Unit Cost</th>
                        <th>Total</th>
                        <th>Batch</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewingGRN.items && viewingGRN.items.length > 0 ? (
                        viewingGRN.items.map((item, index) => (
                          <tr key={index}>
                            <td>{item.product?.name || 'N/A'} ({item.product?.barcode || 'N/A'})</td>
                            <td>{toInteger(item.quantityReceived)}</td>
                            <td>${toNumber(item.unitCost).toFixed(2)}</td>
                            <td>${(toNumber(item.quantityReceived) * toNumber(item.unitCost)).toFixed(2)}</td>
                            <td>{item.batchNumber || '-'}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="5" style={{ textAlign: 'center', padding: '20px' }}>
                            No items found
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="modal-footer" style={{ justifyContent: 'space-between', marginTop: '20px' }}>
                <div>
                  {viewingGRN.status !== 'cancelled' && (
                    <>
                      <button
                        className="btn btn-warning"
                        onClick={() => handleStatusUpdate(viewingGRN.id, 'pending')}
                        disabled={viewingGRN.status === 'pending'}
                        style={{ marginRight: '10px' }}
                      >
                        Mark as Pending
                      </button>
                      <button
                        className="btn btn-success"
                        onClick={() => handleStatusUpdate(viewingGRN.id, 'received')}
                        disabled={viewingGRN.status === 'received'}
                        style={{ marginRight: '10px' }}
                      >
                        Mark as Received
                      </button>
                    </>
                  )}
                </div>
                <button type="button" className="btn btn-secondary" onClick={handleCloseViewDialog}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GRNManagement;