import React, { useState, useEffect } from 'react';
import { get, post, put, del } from '../utils/api';
import SupplierManagement from './SupplierManagement';
import { formatCurrency } from '../utils/currency';
import { useSettings } from '../context/SettingsContext';

const GRNTab = () => {
  const { settings } = useSettings();
  const [grns, setGrns] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openDialog, setOpenDialog] = useState(false);
  const [viewDialog, setViewDialog] = useState(false);
  const [editingGRN, setEditingGRN] = useState(null);
  const [viewingGRN, setViewingGRN] = useState(null);
  const [alert, setAlert] = useState({ show: false, message: '', severity: 'success' });
  const [searchTerm, setSearchTerm] = useState('');
  const [formData, setFormData] = useState({
    supplierId: '',
    purchaseOrderId: '',
    items: [{ productId: '', quantityReceived: '', unitCost: '' }],
    notes: '',
    invoiceNumber: '',
    deliveryNote: '',
    invoiceDate: new Date().toISOString().split('T')[0],
    expectedDeliveryDate: '',
    taxAmount: 0,
    discountAmount: 0
  });
  const [showSupplierModal, setShowSupplierModal] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [grnResponse, supplierResponse, productResponse] = await Promise.all([
        get('/grns'),
        get('/suppliers'),
        get('/products')
      ]);

      setGrns(grnResponse.success ? (grnResponse.data || []) : []);
      setSuppliers(supplierResponse.success ? (supplierResponse.data || []) : []);
      setProducts(productResponse.success ? (productResponse.data || []) : []);
    } catch (error) {
      console.error('Error fetching data:', error);
      showAlert('Error loading data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const showAlert = (message, severity = 'success') => {
    setAlert({ show: true, message, severity });
    setTimeout(() => setAlert({ show: false, message: '', severity: 'success' }), 3000);
  };

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
  };

  const clearSearch = () => {
    setSearchTerm('');
  };

  const filteredGRNs = grns.filter(grn => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      (grn.grnNumber && grn.grnNumber.toLowerCase().includes(term)) ||
      (grn.supplier?.name && grn.supplier.name.toLowerCase().includes(term)) ||
      (grn.invoiceNumber && grn.invoiceNumber.toLowerCase().includes(term))
    );
  });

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
      const response = await get(`/grns/${grn.id}`);
      if (response.success) {
        const fullGRN = response.data;
        setEditingGRN(fullGRN);
        setFormData({
          supplierId: fullGRN.supplierId,
          purchaseOrderId: fullGRN.purchaseOrderId || '',
          items: fullGRN.items.map(item => ({
            productId: item.productId,
            quantityReceived: item.quantityReceived,
            unitCost: item.unitCost,
            batchNumber: item.batchNumber || ''
          })),
          notes: fullGRN.notes || '',
          invoiceNumber: fullGRN.invoiceNumber || '',
          deliveryNote: fullGRN.deliveryNote || '',
          invoiceDate: fullGRN.invoiceDate ? fullGRN.invoiceDate.split('T')[0] : '',
          expectedDeliveryDate: fullGRN.expectedDeliveryDate ? fullGRN.expectedDeliveryDate.split('T')[0] : '',
          taxAmount: fullGRN.taxAmount || 0,
          discountAmount: fullGRN.discountAmount || 0
        });
        setOpenDialog(true);
      }
    } catch (error) {
      console.error('Edit GRN error:', error);
      showAlert('Error loading GRN for editing', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.supplierId) {
      showAlert('Please select a supplier', 'error');
      return;
    }

    if (formData.items.some(item => !item.productId || !item.quantityReceived || !item.unitCost)) {
      showAlert('Please fill all item fields', 'error');
      return;
    }

    try {
      const submissionData = {
        supplierId: parseInt(formData.supplierId),
        purchaseOrderId: formData.purchaseOrderId || null,
        items: formData.items.map(item => ({
          productId: parseInt(item.productId),
          quantityReceived: parseInt(item.quantityReceived),
          unitCost: parseFloat(item.unitCost),
          batchNumber: item.batchNumber || null
        })),
        notes: formData.notes || null,
        invoiceNumber: formData.invoiceNumber || null,
        deliveryNote: formData.deliveryNote || null,
        invoiceDate: formData.invoiceDate || null,
        expectedDeliveryDate: formData.expectedDeliveryDate || null,
        taxAmount: parseFloat(formData.taxAmount) || 0,
        discountAmount: parseFloat(formData.discountAmount) || 0,
        status: 'received'
      };

      let response;
      if (editingGRN) {
        response = await put(`/grns/${editingGRN.id}`, submissionData);
        if (response.success) {
          showAlert('GRN updated successfully');
        }
      } else {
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

  const handleDeleteGRN = async (id) => {
    if (window.confirm('Are you sure you want to cancel this GRN? This will reverse inventory changes.')) {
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

  const handleItemChange = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index][field] = value;
    setFormData({ ...formData, items: newItems });
  };

  const addItem = () => {
    setFormData({
      ...formData,
      items: [...formData.items, { productId: '', quantityReceived: '', unitCost: '' }]
    });
  };

  const removeItem = (index) => {
    if (formData.items.length > 1) {
      const newItems = formData.items.filter((_, i) => i !== index);
      setFormData({ ...formData, items: newItems });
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

  const getStatusBadge = (status) => {
    const colors = {
      received: { bg: 'var(--success-subtle)', text: 'var(--success)' },
      pending: { bg: 'var(--warning-subtle)', text: 'var(--warning)' },
      cancelled: { bg: 'var(--danger-subtle)', text: 'var(--danger)' }
    };

    const color = colors[status] || colors.pending;
    return {
      backgroundColor: color.bg,
      color: color.text,
      padding: '4px 12px',
      borderRadius: 'var(--radius-full)',
      fontSize: '0.85rem',
      fontWeight: '600',
      textTransform: 'uppercase'
    };
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  return (
    <div style={{ padding: '1.5rem', height: '100%', display: 'flex', flexDirection: 'column' }}>
      {alert.show && (
        <div style={{
          position: 'fixed',
          top: '2rem',
          right: '2rem',
          padding: '1rem 1.5rem',
          borderRadius: 'var(--radius-md)',
          backgroundColor: alert.severity === 'success' ? 'var(--success)' : 'var(--danger)',
          color: 'white',
          boxShadow: 'var(--shadow-lg)',
          zIndex: 1000,
          animation: 'fade-in 0.3s ease'
        }}>
          {alert.message}
        </div>
      )}

      {/* Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div style={{ position: 'relative', width: '300px' }}>
          <input
            type="text"
            placeholder="Search GRNs..."
            value={searchTerm}
            onChange={handleSearchChange}
            style={{
              width: '100%',
              padding: '0.5rem 1rem 0.5rem 2.5rem',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-light)',
              backgroundColor: 'var(--bg-card)'
            }}
          />
          <svg style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', width: '18px', height: '18px', color: 'var(--text-muted)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
        </div>
        <button
          onClick={handleOpenDialog}
          style={{
            padding: '0.625rem 1.25rem',
            backgroundColor: 'var(--primary)',
            color: 'white',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            fontWeight: '600',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <svg style={{ width: '18px', height: '18px' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" /></svg>
          New GRN
        </button>
      </div>

      {/* Table Content */}
      <div style={{ flex: 1, overflowY: 'auto', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead style={{ position: 'sticky', top: 0, backgroundColor: 'var(--bg-card)', borderBottom: '2px solid var(--border-light)', zIndex: 10 }}>
            <tr>
              <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>GRN NUMBER</th>
              <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>SUPPLIER</th>
              <th style={{ textAlign: 'left', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>DATE</th>
              <th style={{ textAlign: 'right', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>ITEMS</th>
              <th style={{ textAlign: 'right', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>TOTAL COST</th>
              <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>STATUS</th>
              <th style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>Loading records...</td></tr>
            ) : filteredGRNs.length === 0 ? (
              <tr><td colSpan="7" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>No records found.</td></tr>
            ) : filteredGRNs.map(grn => (
              <tr key={grn.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                <td style={{ padding: '1rem', fontWeight: '600' }}>{grn.grnNumber}</td>
                <td style={{ padding: '1rem' }}>{grn.supplier?.name}</td>
                <td style={{ padding: '1rem' }}>{new Date(grn.receivedDate || grn.createdAt).toLocaleDateString()}</td>
                <td style={{ padding: '1rem', textAlign: 'right' }}>{grn.items?.length || 0}</td>
                <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '700' }}>{formatCurrency(grn.totalCost || 0, settings.currency)}</td>
                <td style={{ padding: '1rem', textAlign: 'center' }}>
                  <span style={getStatusBadge(grn.status)}>{grn.status}</span>
                </td>
                <td style={{ padding: '1rem', textAlign: 'center' }}>
                  <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                    <button onClick={() => handleViewGRN(grn)} style={{ padding: '0.35rem', border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: 'var(--primary)' }} title="View">
                      <svg style={{ width: '18px', height: '18px' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    </button>
                    <button onClick={() => handleEditGRN(grn)} style={{ padding: '0.35rem', border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: 'var(--warning)' }} title="Edit" disabled={grn.status === 'cancelled'}>
                      <svg style={{ width: '18px', height: '18px' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={() => handleDeleteGRN(grn.id)} style={{ padding: '0.35rem', border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: 'var(--danger)' }} title="Void" disabled={grn.status === 'cancelled'}>
                      <svg style={{ width: '18px', height: '18px' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* NEW/EDIT GRN DIALOG */}
      {openDialog && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '2rem' }}>
          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '900px', maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>{editingGRN ? `Edit GRN: ${editingGRN.grnNumber}` : 'New Goods Received Note'}</h3>
              <button onClick={handleCloseDialog} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', fontSize: '1.5rem', color: 'var(--text-muted)' }}>×</button>
            </div>

            <form onSubmit={handleSubmit} style={{ padding: '1.5rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)' }}>Supplier *</label>
                  <select
                    name="supplierId"
                    value={formData.supplierId}
                    onChange={handleInputChange}
                    required
                    style={{ padding: '0.625rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)' }}
                  >
                    <option value="">Select Supplier</option>
                    {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)' }}>Invoice Number</label>
                  <input
                    name="invoiceNumber"
                    value={formData.invoiceNumber}
                    onChange={handleInputChange}
                    style={{ padding: '0.625rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1.5rem', marginBottom: '2rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)' }}>Purchase Order #</label>
                  <input
                    name="purchaseOrderId"
                    value={formData.purchaseOrderId}
                    onChange={handleInputChange}
                    style={{ padding: '0.625rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)' }}>Delivery Note</label>
                  <input
                    name="deliveryNote"
                    value={formData.deliveryNote}
                    onChange={handleInputChange}
                    style={{ padding: '0.625rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)' }}>Invoice Date</label>
                  <input
                    type="date"
                    name="invoiceDate"
                    value={formData.invoiceDate}
                    onChange={handleInputChange}
                    style={{ padding: '0.625rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h4 style={{ margin: 0 }}>Items</h4>
                  <button type="button" onClick={addItem} style={{ padding: '0.4rem 0.8rem', backgroundColor: 'var(--bg-main)', border: '1px solid var(--primary)', color: 'var(--primary)', borderRadius: 'var(--radius-md)', cursor: 'pointer', fontSize: '0.85rem', fontWeight: '600' }}>+ Add Row</button>
                </div>

                <div style={{ border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead style={{ backgroundColor: 'var(--bg-main)' }}>
                      <tr>
                        <th style={{ padding: '0.75rem', textAlign: 'left', fontSize: '0.75rem', color: 'var(--text-muted)' }}>PRODUCT *</th>
                        <th style={{ padding: '0.75rem', textAlign: 'right', fontSize: '0.75rem', width: '120px', color: 'var(--text-muted)' }}>QTY *</th>
                        <th style={{ padding: '0.75rem', textAlign: 'right', fontSize: '0.75rem', width: '150px', color: 'var(--text-muted)' }}>UNIT COST *</th>
                        <th style={{ padding: '0.75rem', textAlign: 'center', fontSize: '0.75rem', width: '60px' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {formData.items.map((item, idx) => (
                        <tr key={idx} style={{ borderTop: '1px solid var(--border-light)' }}>
                          <td style={{ padding: '0.5rem' }}>
                            <select
                              value={item.productId}
                              onChange={(e) => handleItemChange(idx, 'productId', e.target.value)}
                              required
                              style={{ width: '100%', padding: '0.5rem', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-card)' }}
                            >
                              <option value="">Select Product</option>
                              {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                          </td>
                          <td style={{ padding: '0.5rem' }}>
                            <input
                              type="number"
                              value={item.quantityReceived}
                              onChange={(e) => handleItemChange(idx, 'quantityReceived', e.target.value)}
                              required
                              style={{ width: '100%', padding: '0.5rem', textAlign: 'right', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-sm)' }}
                            />
                          </td>
                          <td style={{ padding: '0.5rem' }}>
                            <input
                              type="number"
                              step="0.01"
                              value={item.unitCost}
                              onChange={(e) => handleItemChange(idx, 'unitCost', e.target.value)}
                              required
                              style={{ width: '100%', padding: '0.5rem', textAlign: 'right', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-sm)' }}
                            />
                          </td>
                          <td style={{ padding: '0.5rem', textAlign: 'center' }}>
                            <button type="button" onClick={() => removeItem(idx)} style={{ color: 'var(--danger)', border: 'none', background: 'none', cursor: 'pointer' }}>×</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ marginBottom: '2rem' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>Notes</label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleInputChange}
                  rows="3"
                  style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', resize: 'none' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border-light)' }}>
                <button type="button" onClick={handleCloseDialog} style={{ padding: '0.75rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'transparent', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" style={{ padding: '0.75rem 2rem', borderRadius: 'var(--radius-md)', border: 'none', backgroundColor: 'var(--primary)', color: 'white', fontWeight: '700', cursor: 'pointer' }}>
                  {editingGRN ? 'Update GRN' : 'Save GRN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW GRN DIALOG */}
      {viewDialog && viewingGRN && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '2rem' }}>
          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', width: '100%', maxWidth: '800px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>GRN Details: {viewingGRN.grnNumber}</h3>
              <button onClick={handleCloseViewDialog} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', fontSize: '1.5rem', color: 'var(--text-muted)' }}>×</button>
            </div>

            <div style={{ padding: '1.5rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.5rem', marginBottom: '2rem' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>SUPPLIER</div>
                  <div style={{ fontWeight: '600' }}>{viewingGRN.supplier?.name}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>INVOICE #</div>
                  <div style={{ fontWeight: '600' }}>{viewingGRN.invoiceNumber || '-'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>DATE</div>
                  <div style={{ fontWeight: '600' }}>{new Date(viewingGRN.receivedDate || viewingGRN.createdAt).toLocaleDateString()}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>STATUS</div>
                  <span style={getStatusBadge(viewingGRN.status)}>{viewingGRN.status}</span>
                </div>
              </div>

              <div style={{ border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', overflow: 'hidden', marginBottom: '2rem' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead style={{ backgroundColor: 'var(--bg-main)' }}>
                    <tr>
                      <th style={{ padding: '0.75rem', textAlign: 'left', fontSize: '0.75rem', color: 'var(--text-muted)' }}>PRODUCT</th>
                      <th style={{ padding: '0.75rem', textAlign: 'right', fontSize: '0.75rem', width: '100px', color: 'var(--text-muted)' }}>QTY</th>
                      <th style={{ padding: '0.75rem', textAlign: 'right', fontSize: '0.75rem', width: '120px', color: 'var(--text-muted)' }}>COST</th>
                      <th style={{ padding: '0.75rem', textAlign: 'right', fontSize: '0.75rem', width: '120px', color: 'var(--text-muted)' }}>TOTAL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewingGRN.items?.map((item, idx) => (
                      <tr key={idx} style={{ borderTop: '1px solid var(--border-light)' }}>
                        <td style={{ padding: '0.75rem' }}>{item.product?.name}</td>
                        <td style={{ padding: '0.75rem', textAlign: 'right' }}>{item.quantityReceived}</td>
                        <td style={{ padding: '0.75rem', textAlign: 'right' }}>{formatCurrency(item.unitCost, settings.currency)}</td>
                        <td style={{ padding: '0.75rem', textAlign: 'right', fontWeight: '600' }}>{formatCurrency(item.quantityReceived * item.unitCost, settings.currency)}</td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: '2px solid var(--border-light)', backgroundColor: 'var(--bg-main)' }}>
                      <td colSpan="3" style={{ padding: '1rem', textAlign: 'right', fontWeight: '700' }}>NET TOTAL</td>
                      <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '800', color: 'var(--primary)', fontSize: '1.1rem' }}>{formatCurrency(viewingGRN.totalCost, settings.currency)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', paddingTop: '1rem' }}>
                {viewingGRN.status !== 'cancelled' && (
                  <button
                    onClick={() => handleDeleteGRN(viewingGRN.id)}
                    style={{ padding: '0.75rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--danger)', backgroundColor: 'transparent', color: 'var(--danger)', fontWeight: '600', cursor: 'pointer' }}
                  >
                    Void GRN
                  </button>
                )}
                <button onClick={handleCloseViewDialog} style={{ padding: '0.75rem 1.5rem', borderRadius: 'var(--radius-md)', border: 'none', backgroundColor: 'var(--bg-main)', fontWeight: '600', cursor: 'pointer' }}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GRNTab;