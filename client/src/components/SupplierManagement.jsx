import React, { useState, useEffect, useCallback } from 'react';
import { get, post, put, del } from '../utils/api';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import DataActionsShortcutsBar from './common/DataActionsShortcutsBar';

const SupplierManagement = () => {
  const { t } = useTranslation();
  const { canDelete } = useAuth();
  const [suppliers, setSuppliers] = useState([]);
  // const [loading, setLoading] = useState(true); // TODO: Implement loading indicator
  const [openDialog, setOpenDialog] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [alert, setAlert] = useState({ show: false, message: '', severity: 'success' });
  const [formData, setFormData] = useState({
    name: '',
    contactPerson: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    country: '',
    taxId: '',
    paymentTerms: '',
    isActive: true,
    notes: ''
  });

  useEffect(() => {
    fetchSuppliers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchSuppliers = async () => {
    try {
      const response = await get('/suppliers');
      if (response.success) {
        setSuppliers(response.data || []);
      } else {
        showAlert(response.message || 'Error fetching suppliers', 'error');
        setSuppliers([]);
      }
    } catch (error) {
      console.error('Supplier fetch error:', error);
      showAlert('Network error fetching suppliers', 'error');
      setSuppliers([]);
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


  const handleOpenDialog = (supplier = null) => {
    setEditingSupplier(supplier);
    if (supplier) {
      setFormData({
        name: supplier.name || '',
        contactPerson: supplier.contactPerson || '',
        email: supplier.email || '',
        phone: supplier.phone || '',
        address: supplier.address || '',
        city: supplier.city || '',
        country: supplier.country || '',
        taxId: supplier.taxId || '',
        paymentTerms: supplier.paymentTerms || '',
        isActive: supplier.isActive !== undefined ? supplier.isActive : true,
        notes: supplier.notes || ''
      });
    } else {
      setFormData({
        name: '',
        contactPerson: '',
        email: '',
        phone: '',
        address: '',
        city: '',
        country: '',
        taxId: '',
        paymentTerms: '',
        isActive: true,
        notes: ''
      });
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingSupplier(null);
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      if (editingSupplier) {
        // Update existing supplier
        await put(`/suppliers/${editingSupplier.id}`, formData);
        showAlert('Supplier updated successfully');
      } else {
        // Create new supplier
        await post('/suppliers', formData);
        showAlert('Supplier created successfully');
      }
      
      handleCloseDialog();
      fetchSuppliers();
    } catch (error) {
      showAlert(error.response?.data?.message || 'Error saving supplier', 'error');
    }
  };

  const selectedSupplier = suppliers && suppliers.length > 0 && selectedIndex >= 0 && selectedIndex < suppliers.length ? suppliers[selectedIndex] : null;

  // Keyboard shortcuts (like Transaction History)
  useEffect(() => {
    const onKey = (e) => {
      const target = e.target;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT') return;
      if (openDialog) {
        if (e.key === 'Escape') { e.preventDefault(); handleCloseDialog(); }
        return;
      }
      if (e.key === 'ArrowDown' && suppliers.length > 0) {
        e.preventDefault();
        setSelectedIndex(prev => Math.min(prev + 1, suppliers.length - 1));
      } else if (e.key === 'ArrowUp' && suppliers.length > 0) {
        e.preventDefault();
        setSelectedIndex(prev => Math.max(prev - 1, 0));
      } else if (e.key === 'Enter' || e.key.toLowerCase() === 'v' || e.key.toLowerCase() === 'e') {
        e.preventDefault();
        if (selectedSupplier) handleOpenDialog(selectedSupplier);
      } else if (e.key === 'Delete' && canDelete && selectedSupplier) {
        e.preventDefault();
        handleDelete(selectedSupplier.id);
      } else if (e.key === 'Escape') {
        setSelectedIndex(-1);
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [suppliers, selectedIndex, selectedSupplier, openDialog, canDelete]);

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this supplier?')) {
      try {
        await del(`/suppliers/${id}`);
        showAlert('Supplier deleted successfully');
        fetchSuppliers();
      } catch (error) {
        showAlert(error.response?.data?.message || 'Error deleting supplier', 'error');
      }
    }
  };

  return (
    <div className="supplier-management">
      {alert.show && (
        <div className={`alert alert-${alert.severity}`}>
          {alert.message}
          <button onClick={() => setAlert({ show: false, message: '', severity: 'success' })}>×</button>
        </div>
      )}

      <DataActionsShortcutsBar showDelete={canDelete} />
      <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Supplier Management</h2>
        <button
          data-pos-action="add-new"
          className="btn btn-primary"
          onClick={() => handleOpenDialog()}
        >
          {t('common.add')} <span style={{ marginLeft: 6 }}><kbd>F8</kbd></span>
        </button>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Supplier Name</th>
              <th>Contact Person</th>
              <th>Email</th>
              <th>Phone</th>
              <th>City</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {suppliers && suppliers.length > 0 ? (
              suppliers.map((supplier, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                <tr
                  key={supplier.id}
                  onClick={() => setSelectedIndex(idx)}
                  style={{ backgroundColor: isSelected ? 'var(--primary-subtle)' : 'transparent', cursor: 'pointer' }}
                >
                  <td>{supplier.id}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                        <path d="M14 3a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h12zM2 2a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H2z"/>
                        <path d="M3 5.5a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5zM3 8a.5.5 0 0 1 .5-.5h9a.5.5 0 0 1 0 1h-9A.5.5 0 0 1 3 8zm0 2.5a.5.5 0 0 1 .5-.5h6a.5.5 0 0 1 0 1h-6a.5.5 0 0 1-.5-.5z"/>
                      </svg>
                      {supplier.name}
                    </div>
                  </td>
                  <td>{supplier.contactPerson || '-'}</td>
                  <td>{supplier.email || '-'}</td>
                  <td>{supplier.phone || '-'}</td>
                  <td>{supplier.city || '-'}</td>
                  <td>
                    <span className={`badge ${supplier.isActive ? 'badge-success' : 'badge-secondary'}`}>
                      {supplier.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => handleOpenDialog(supplier)}
                        title="View/Edit (V/E)"
                      >
                        <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                          <path d="M15.502 1.94a.5.5 0 0 1 0 .706L14.459 3.69l-2-2L13.502.646a.5.5 0 0 1 .707 0l1.293 1.293zm-1.75 2.456-2-2L4.939 9.21a.5.5 0 0 0-.121.196l-.805 2.414a.25.25 0 0 0 .316.316l2.414-.805a.5.5 0 0 0 .196-.12l6.813-6.814z"/>
                          <path fillRule="evenodd" d="M1 13.5A1.5 1.5 0 0 0 2.5 15h11a1.5 1.5 0 0 0 1.5-1.5v-6a.5.5 0 0 0-1 0v6a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5v-11a.5.5 0 0 1 .5-.5H9a.5.5 0 0 0 0-1H2.5A1.5 1.5 0 0 0 1 2.5v11z"/>
                        </svg>
                        <kbd style={{ fontSize: 10, padding: '1px 4px', marginLeft: 4, border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>E</kbd>
                      </button>
                      {canDelete && (
                      <button
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleDelete(supplier.id)}
                        disabled={!supplier.isActive}
                        title="Delete (Del)"
                      >
                        <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                          <path d="M5.5 5.5A.5.5 0 0 1 6 6v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm2.5 0a.5.5 0 0 1 .5.5v6a.5.5 0 0 1-1 0V6a.5.5 0 0 1 .5-.5zm3 .5a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0V6z"/>
                          <path fillRule="evenodd" d="M14.5 3a1 1 0 0 1-1 1H13v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V4h-.5a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1H6a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1h3.5a1 1 0 0 1 1 1v1zM4.118 4 4 4.059V13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V4.059L11.882 4H4.118zM2.5 3V2h11v1h-11z"/>
                        </svg>
                        <kbd style={{ fontSize: 10, padding: '1px 4px', marginLeft: 4, border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>Del</kbd>
                      </button>
                      )}
                    </div>
                  </td>
                </tr>
              );})
            ) : (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                  {suppliers ? 'No suppliers found' : 'Loading suppliers...'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {openDialog && (
        <div className="modal-overlay">
          <div className="modal-container">
            <div className="modal-header">
              <h3>{editingSupplier ? t('common.edit') : t('common.add')}</h3>
              <button className="modal-close" onClick={handleCloseDialog}>×</button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleSubmit}>
                <div className="form-group">
                  <label>Supplier Name *</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Contact Person</label>
                  <input
                    type="text"
                    name="contactPerson"
                    value={formData.contactPerson}
                    onChange={handleInputChange}
                  />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                  />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input
                    type="text"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                  />
                </div>
                <div className="form-group">
                  <label>Address</label>
                  <textarea
                    name="address"
                    value={formData.address}
                    onChange={handleInputChange}
                    rows="3"
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div className="form-group">
                    <label>City</label>
                    <input
                      type="text"
                      name="city"
                      value={formData.city}
                      onChange={handleInputChange}
                    />
                  </div>
                  <div className="form-group">
                    <label>Country</label>
                    <input
                      type="text"
                      name="country"
                      value={formData.country}
                      onChange={handleInputChange}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div className="form-group">
                    <label>Tax ID</label>
                    <input
                      type="text"
                      name="taxId"
                      value={formData.taxId}
                      onChange={handleInputChange}
                    />
                  </div>
                  <div className="form-group">
                    <label>Payment Terms</label>
                    <input
                      type="text"
                      name="paymentTerms"
                      value={formData.paymentTerms}
                      onChange={handleInputChange}
                    />
                  </div>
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
                <div className="form-group">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      name="isActive"
                      checked={formData.isActive}
                      onChange={handleInputChange}
                    />
                    Active Supplier
                  </label>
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

export default SupplierManagement;
