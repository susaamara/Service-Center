import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { get, post, put, del } from '../utils/api';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import ProductSearchModal from './ProductSearchModal';
import GlobalSearchBar from './common/GlobalSearchBar';
import DataActionsShortcutsBar from './common/DataActionsShortcutsBar';
import { useSettings } from '../context/SettingsContext';
import { formatCurrency } from '../utils/currency';

const ITEMS_PER_PAGE = 10;
const MENU_ITEMS = [
  { id: 'grn_list', key: '1', labelKey: 'grn.grnData' },
  { id: 'suppliers', key: '2', labelKey: 'common.suppliers' },
  { id: 'warehouses', key: '3', labelKey: 'warehouse.warehouses' },
  { id: 'stock', key: '4', labelKey: 'stock.title' },
  { id: 'transfers', key: '5', labelKey: 'warehouse.transferStock' }
];

const EnhancedGRNManagement = ({ embedMode = false, activeTab: controlledTab }) => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useSettings();
  const { canDelete } = useAuth();
  const [internalTab, setInternalTab] = useState('grn_list');
  const activeTab = embedMode && controlledTab ? controlledTab : internalTab;
  const setActiveTab = embedMode && controlledTab ? () => {} : setInternalTab;
  const [grns, setGrns] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [batches, setBatches] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [openDialog, setOpenDialog] = useState(false);
  const [viewDialog, setViewDialog] = useState(false);
  const [editingGRN, setEditingGRN] = useState(null);
  const [viewingGRN, setViewingGRN] = useState(null);
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [newSupplier, setNewSupplier] = useState({ name: '', contactPerson: '', phone: '', email: '', address: '' });
  const [alert, setAlert] = useState({ show: false, message: '', severity: 'success' });
  const [productSearchForIndex, setProductSearchForIndex] = useState(null);
  const [isProductSearchOpen, setIsProductSearchOpen] = useState(false);
  const [selectedWarehouseForStock, setSelectedWarehouseForStock] = useState('');
  const [warehouseStock, setWarehouseStock] = useState([]);
  const [loadingStock, setLoadingStock] = useState(false);
  const [lowStockFilter, setLowStockFilter] = useState(false);
  const [transferData, setTransferData] = useState({ sourceWarehouseId: '', destinationWarehouseId: '', items: [], notes: '' });
  const [isTransferProductSearchOpen, setIsTransferProductSearchOpen] = useState(false);
  const [openWarehouseDialog, setOpenWarehouseDialog] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState(null);
  const [warehouseFormData, setWarehouseFormData] = useState({ name: '', location: '', type: 'Store', parentId: '' });
  const [grnPage, setGrnPage] = useState(1);
  const [supplierPage, setSupplierPage] = useState(1);
  const [warehousePage, setWarehousePage] = useState(1);
  const [stockPage, setStockPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [grnSubmitting, setGrnSubmitting] = useState(false);
  const [supplierSaving, setSupplierSaving] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [formData, setFormData] = useState({
    supplierId: '',
    warehouseId: '',
    purchaseOrderId: '',
    items: [{ productId: '', quantityReceived: '', unitCost: '', sellingPrice: '', batchNumber: '', expiryDate: '' }],
    notes: '',
    invoiceNumber: '',
    deliveryNote: ''
  });

  // Refs for keyboard navigation
  const nameInputRef = useRef(null);
  const sellingPriceRefs = useRef([]);
  const searchInputRef = useRef(null);
  const tableContainerRef = useRef(null);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'stock' && selectedWarehouseForStock) {
      setStockPage(1);
      fetchWarehouseStock(selectedWarehouseForStock);
    }
  }, [activeTab, selectedWarehouseForStock, lowStockFilter]);

  useEffect(() => {
    const handleShortcuts = (e) => {
      if (!e.altKey) return;
      const code = e.code;
      if (code && /^Digit[1-5]$/.test(code)) {
        e.preventDefault();
        const item = MENU_ITEMS[parseInt(code.slice(-1), 10) - 1];
        if (item) setActiveTab(item.id);
        return;
      }
      if (code === 'KeyN') { e.preventDefault(); handleOpenDialog(); return; }
      if (code === 'KeyS' && openDialog && editingGRN) { e.preventDefault(); document.querySelector('.modal-container form button[type="submit"]')?.click(); return; }
      if (code === 'KeyC') { e.preventDefault(); copyPreviousGRN(); return; }
      if (code === 'KeyP' && openDialog && editingGRN && sellingPriceRefs.current[0]) { e.preventDefault(); sellingPriceRefs.current[0].focus(); }
    };
    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, [openDialog, editingGRN]);

  const fetchData = async () => {
    try {
      const [grnResponse, supplierResponse, productResponse, batchResponse, warehouseResponse] = await Promise.all([
        get('/grns'),
        get('/suppliers'),
        get('/products'),
        get('/batches'),
        get('/warehouses')
      ]);

      setGrns(grnResponse.success ? (grnResponse.data || []) : []);
      setSuppliers(supplierResponse.success ? (supplierResponse.data || []) : []);
      setProducts(productResponse.success ? (productResponse.data || []) : []);
      setBatches(batchResponse.success ? (batchResponse.data || []) : []);
      setWarehouses(warehouseResponse.success ? (warehouseResponse.data || []) : []);
    } catch (error) {
      console.error('Data fetch error:', error);
      showAlert(t('messages.networkError'), 'error');
    }
  };

  const showAlert = (message, severity = 'success') => {
    setAlert({ show: true, message, severity });
    setTimeout(() => setAlert({ show: false, message: '', severity: 'success' }), 5000);
  };

  const toNumber = (value, defaultValue = 0) => {
    if (value === null || value === undefined) return defaultValue;
    const num = parseFloat(value);
    return isNaN(num) ? defaultValue : num;
  };

  const loadProductsAndWarehouses = async () => {
    try {
      const [productResponse, warehouseResponse] = await Promise.all([
        get('/products'),
        get('/warehouses')
      ]);
      if (productResponse.success && productResponse.data) {
        setProducts(productResponse.data || []);
      }
      if (warehouseResponse.success && warehouseResponse.data) {
        setWarehouses(warehouseResponse.data || []);
      }
      if (!productResponse.success) {
        showAlert(t('messages.networkError') || 'Failed to load products', 'error');
      }
      if (!warehouseResponse.success) {
        showAlert('Failed to load warehouses', 'warning');
      }
    } catch (err) {
      console.error('Load products/warehouses error:', err);
      showAlert(t('messages.networkError') || 'Failed to load products and warehouses', 'error');
    }
  };

  const handleOpenDialog = () => {
    setSearchParams({ tab: 'grn_add' }, { replace: true });
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingGRN(null);
    sellingPriceRefs.current = [];
  };

  const copyPreviousGRN = async () => {
    try {
      const response = await get('/grns/last');
      if (response.success && response.data) {
        const lastGRN = response.data;
        setFormData({
          supplierId: lastGRN.supplierId || '',
          warehouseId: lastGRN.warehouseId || '',
          purchaseOrderId: lastGRN.purchaseOrderId || '',
          items: lastGRN.items?.map(item => ({
            productId: item.productId || '',
            quantityReceived: item.quantityReceived || '',
            unitCost: item.unitCost || '',
            sellingPrice: item.sellingPrice || '',
            batchNumber: item.batchNumber || '',
            expiryDate: item.expiryDate ? item.expiryDate.split('T')[0] : ''
          })) || [{ productId: '', quantityReceived: '', unitCost: '', sellingPrice: '', batchNumber: '', expiryDate: '' }],
          notes: lastGRN.notes || '',
          invoiceNumber: lastGRN.invoiceNumber || '',
          deliveryNote: lastGRN.deliveryNote || ''
        });
        setOpenDialog(true);
        showAlert(t('grn.copySuccess') || 'Previous GRN copied successfully');
      } else {
        showAlert('No previous GRN found', 'warning');
      }
    } catch (error) {
      console.error('Copy GRN error:', error);
      showAlert(t('messages.saveError'), 'error');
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
      items: [...prev.items, { productId: '', quantityReceived: '', unitCost: '', sellingPrice: '', batchNumber: '', expiryDate: '' }]
    }));
  };

  const removeItem = (index) => {
    const newItems = formData.items.filter((_, i) => i !== index);
    setFormData(prev => ({ ...prev, items: newItems }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (grnSubmitting) return;
    setGrnSubmitting(true);
    try {
      const validItems = formData.items
        .filter(item => item.productId && item.quantityReceived && item.unitCost)
        .map(item => ({
          ...item,
          productId: toNumber(item.productId),
          quantityReceived: toNumber(item.quantityReceived),
          unitCost: toNumber(item.unitCost),
          sellingPrice: item.sellingPrice ? toNumber(item.sellingPrice) : null,
          batchNumber: item.batchNumber?.trim() || null,
          expiryDate: item.expiryDate || null
        }));

      if (validItems.length === 0) {
        showAlert('Please add at least one valid item', 'error');
        setGrnSubmitting(false);
        return;
      }

      const submissionData = {
        ...formData,
        supplierId: toNumber(formData.supplierId),
        warehouseId: formData.warehouseId ? toNumber(formData.warehouseId) : null,
        items: validItems
      };

      let response;
      if (editingGRN) {
        response = await put(`/grns/${editingGRN.id}`, submissionData);
        if (response.success) {
          showAlert(t('messages.saveSuccess'));
        }
      } else {
        response = await post('/grns', submissionData);
        if (response.success) {
          showAlert(t('messages.saveSuccess'));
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
    } finally {
      setGrnSubmitting(false);
    }
  };

  const getProductBatches = (productId) => {
    return batches.filter(batch => batch.productId === parseInt(productId));
  };

  const fetchWarehouseStock = async (warehouseId) => {
    setLoadingStock(true);
    try {
      const url = lowStockFilter ? `/warehouses/${warehouseId}/stock?lowStock=true` : `/warehouses/${warehouseId}/stock`;
      const response = await get(url);
      if (response.success) setWarehouseStock(response.data || []);
    } catch (err) {
      showAlert(t('messages.networkError') || 'Failed to fetch stock', 'error');
    } finally {
      setLoadingStock(false);
    }
  };

  const handleAddProductFromSearch = (product, quantity) => {
    if (productSearchForIndex === null) return;
    const qty = parseInt(quantity, 10) || 1;
    const newItems = [...formData.items];
    const idx = productSearchForIndex;
    if (newItems[idx]) {
      newItems[idx] = {
        ...newItems[idx],
        productId: product.id,
        quantityReceived: qty,
        unitCost: product.costPrice || newItems[idx].unitCost || 0,
        sellingPrice: product.sellingPrice ?? newItems[idx].sellingPrice ?? ''
      };
      setFormData(prev => ({ ...prev, items: newItems }));
    }
    setProductSearchForIndex(null);
    setIsProductSearchOpen(false);
  };

  const handleAddProductToTransfer = (product) => {
    if (transferData.items.some(i => i.productId === product.id)) {
      showAlert(t('grn.productAlreadyAdded') || 'Product already added', 'warning');
      return;
    }
    setTransferData(prev => ({
      ...prev,
      items: [...prev.items, { productId: product.id, productName: product.name, barcode: product.barcode, quantity: 1 }]
    }));
    setIsTransferProductSearchOpen(false);
  };

  const handleTransferItemChange = (index, field, value) => {
    const newItems = [...transferData.items];
    newItems[index][field] = value;
    setTransferData(prev => ({ ...prev, items: newItems }));
  };

  const handleRemoveTransferItem = (index) => {
    setTransferData(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }));
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    if (transferData.items.length === 0 || transferData.sourceWarehouseId === transferData.destinationWarehouseId) {
      showAlert(t('warehouse.confirmTransfer') ? 'Select different source and destination' : 'Invalid transfer', 'error');
      return;
    }
    try {
      const res = await post('/warehouses/transfer', transferData);
      if (res.success) {
        showAlert(t('messages.saveSuccess') || 'Transfer successful');
        setTransferData({ sourceWarehouseId: '', destinationWarehouseId: '', items: [], notes: '' });
      } else showAlert(res.message || 'Transfer failed', 'error');
    } catch (err) {
      showAlert(t('messages.networkError') || 'Transfer failed', 'error');
    }
  };

  const handleOpenWarehouseDialog = (wh = null) => {
    if (wh) {
      setEditingWarehouse(wh);
      setWarehouseFormData({ name: wh.name, location: wh.location || '', type: wh.type || 'Store', parentId: wh.parentId || '' });
    } else {
      setEditingWarehouse(null);
      setWarehouseFormData({ name: '', location: '', type: 'Store', parentId: '' });
    }
    setOpenWarehouseDialog(true);
  };

  const handleWarehouseInputChange = (e) => {
    const { name, value } = e.target;
    setWarehouseFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleWarehouseSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = editingWarehouse
        ? await put(`/warehouses/${editingWarehouse.id}`, warehouseFormData)
        : await post('/warehouses', warehouseFormData);
      if (res.success) {
        showAlert(t('messages.saveSuccess'));
        setOpenWarehouseDialog(false);
        fetchData();
      } else showAlert(res.message || 'Failed', 'error');
    } catch (err) {
      showAlert(t('messages.saveError') || 'Error', 'error');
    }
  };

  const handleWarehouseDelete = async (id) => {
    if (!window.confirm(t('messages.confirmDelete'))) return;
    try {
      const res = await del(`/warehouses/${id}`);
      if (res.success) { showAlert(t('messages.deleteSuccess')); fetchData(); }
      else showAlert(res.message || 'Failed', 'error');
    } catch (err) { showAlert(t('messages.deleteError') || 'Error', 'error'); }
  };

  const handleViewGRN = async (grn) => {
    try {
      const res = await get(`/grns/${grn.id}`);
      if (res.success) { setViewingGRN(res.data); setViewDialog(true); }
      else showAlert(t('messages.networkError'), 'error');
    } catch (err) { showAlert(t('messages.networkError'), 'error'); }
  };

  const handleEditGRN = async (grn) => {
    if (grn.status === 'cancelled') { showAlert(t('grn.cannotEditCancelled') || 'Cannot edit cancelled GRN', 'error'); return; }
    try {
      const res = await get(`/grns/${grn.id}`);
      if (res.success) {
        const full = res.data;
        setEditingGRN(full);
        setFormData({
          supplierId: full.supplierId || '',
          warehouseId: full.warehouseId || '',
          purchaseOrderId: full.purchaseOrderId || '',
          items: full.items?.map(it => ({
            productId: it.productId || '',
            quantityReceived: it.quantityReceived || '',
            unitCost: it.unitCost || '',
            sellingPrice: it.sellingPrice || '',
            batchNumber: it.batchNumber || '',
            expiryDate: it.expiryDate ? it.expiryDate.split('T')[0] : ''
          })) || [{ productId: '', quantityReceived: '', unitCost: '', sellingPrice: '', batchNumber: '', expiryDate: '' }],
          notes: full.notes || '',
          invoiceNumber: full.invoiceNumber || '',
          deliveryNote: full.deliveryNote || ''
        });
        setOpenDialog(true);
      }
    } catch (err) { showAlert(t('messages.networkError'), 'error'); }
  };

  const handleDeleteGRN = async (id) => {
    if (!window.confirm(t('grn.confirmCancel') || 'Cancel this GRN? This will reverse inventory.')) return;
    try {
      const res = await del(`/grns/${id}`);
      if (res.success) { showAlert(t('grn.cancelledSuccess') || 'GRN cancelled'); fetchData(); }
      else showAlert(res.message || 'Error', 'error');
    } catch (err) { showAlert(t('messages.networkError'), 'error'); }
  };

  const handlePrintGRN = async (grn) => {
    try {
      const res = await get(`/grns/${grn.id}`);
      if (!res.success || !res.data) return;
      const g = res.data;
      const itemsHtml = (g.items || []).map(it => `<tr><td>${it.product?.name || '-'}</td><td>${it.quantityReceived}</td><td>${it.unitCost ?? '-'}</td><td>${it.sellingPrice != null && it.sellingPrice !== '' ? it.sellingPrice : '-'}</td><td>${(it.quantityReceived || 0) * (it.unitCost || 0)}</td></tr>`).join('');
      const html = `<!DOCTYPE html><html><head><title>GRN ${g.grnNumber}</title><style>body{font-family:sans-serif;padding:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px;text-align:left}</style></head><body>
        <h2>Goods Received Note - ${g.grnNumber}</h2>
        <p><strong>Supplier:</strong> ${g.supplier?.name || '-'} | <strong>Date:</strong> ${g.receivedDate ? new Date(g.receivedDate).toLocaleDateString() : '-'}</p>
        <table><thead><tr><th>Product</th><th>Qty</th><th>Unit Cost</th><th>Selling Price</th><th>Total</th></tr></thead><tbody>${itemsHtml}</tbody></table>
        <p><strong>Total Cost:</strong> ${formatCurrency(g.totalCost || 0, settings?.currency || 'LKR')}</p>
      </body></html>`;
      const w = window.open('', '_blank');
      w.document.write(html);
      w.document.close();
      w.print();
      w.close();
    } catch (err) { showAlert(t('messages.networkError'), 'error'); }
  };

  const handleSupplierEdit = (s) => {
    setEditingSupplier(s);
    setNewSupplier({ name: s.name, contactPerson: s.contactPerson || '', phone: s.phone || '', email: s.email || '', address: s.address || '' });
    setShowSupplierModal(true);
  };

  const handleSupplierDelete = async (id) => {
    if (!window.confirm(t('messages.confirmDelete'))) return;
    try {
      const res = await del(`/suppliers/${id}`);
      if (res.success) { showAlert(t('messages.deleteSuccess')); fetchData(); setShowSupplierModal(false); }
      else showAlert(res.message || 'Failed', 'error');
    } catch (err) { showAlert(t('messages.deleteError'), 'error'); }
  };

  const handleSupplierSubmit = async (e) => {
    e.preventDefault();
    if (supplierSaving || !newSupplier.name.trim()) return;
    setSupplierSaving(true);
    try {
      const payload = { name: newSupplier.name.trim(), contactPerson: newSupplier.contactPerson?.trim(), phone: newSupplier.phone?.trim(), email: newSupplier.email?.trim(), address: newSupplier.address?.trim() };
      const res = editingSupplier ? await put(`/suppliers/${editingSupplier.id}`, payload) : await post('/suppliers', payload);
      if (res.success) {
        showAlert(t('messages.saveSuccess'));
        setShowSupplierModal(false);
        if (!editingSupplier && res.data && openDialog) {
          setFormData(prev => ({ ...prev, supplierId: res.data.id }));
        }
        setEditingSupplier(null);
        setNewSupplier({ name: '', contactPerson: '', phone: '', email: '', address: '' });
        fetchData();
      } else showAlert(res.message || 'Failed', 'error');
    } catch (err) { showAlert(t('messages.saveError'), 'error'); }
    finally { setSupplierSaving(false); }
  };

  const paginate = (arr, page, perPage) => {
    const start = (page - 1) * perPage;
    return { data: (arr || []).slice(start, start + perPage), total: (arr || []).length, totalPages: Math.ceil((arr || []).length / perPage) };
  };

  // Search filters: GRN (grnNumber, supplier, date), Suppliers (name, company/contact, phone), Warehouses (name, location), Stock (product, warehouse, batch)
  const term = searchTerm.trim().toLowerCase();
  const filteredGrns = useMemo(() => {
    if (!term) return grns;
    return grns.filter(g =>
      (g.grnNumber && g.grnNumber.toLowerCase().includes(term)) ||
      (g.supplier?.name && g.supplier.name.toLowerCase().includes(term)) ||
      (g.receivedDate && new Date(g.receivedDate).toLocaleDateString().toLowerCase().includes(term))
    );
  }, [grns, term]);

  const filteredSuppliers = useMemo(() => {
    if (!term) return suppliers;
    return suppliers.filter(s =>
      (s.name && s.name.toLowerCase().includes(term)) ||
      (s.contactPerson && s.contactPerson.toLowerCase().includes(term)) ||
      (s.phone && s.phone.includes(term)) ||
      (s.email && s.email.toLowerCase().includes(term)) ||
      (s.address && s.address.toLowerCase().includes(term))
    );
  }, [suppliers, term]);

  const warehouseList = useMemo(() => {
    const roots = warehouses.filter(w => !w.parentId).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const children = warehouses.filter(w => w.parentId).sort((a, b) => {
      const pa = warehouses.find(p => p.id === a.parentId)?.name || '';
      const pb = warehouses.find(p => p.id === b.parentId)?.name || '';
      if (pa !== pb) return pa.localeCompare(pb);
      return (a.name || '').localeCompare(b.name || '');
    });
    return [...roots, ...children];
  }, [warehouses]);

  const filteredWarehouses = useMemo(() => {
    if (!term) return warehouseList;
    return warehouseList.filter(w =>
      (w.name && w.name.toLowerCase().includes(term)) ||
      (w.location && w.location.toLowerCase().includes(term)) ||
      (w.parentWarehouse?.name && w.parentWarehouse.name.toLowerCase().includes(term))
    );
  }, [warehouseList, term]);

  const filteredWarehouseStock = useMemo(() => {
    if (!term) return warehouseStock;
    const wh = warehouses.find(w => w.id === selectedWarehouseForStock);
    return warehouseStock.filter(s =>
      (s.product?.name && s.product.name.toLowerCase().includes(term)) ||
      (s.product?.barcode && s.product.barcode.toLowerCase().includes(term)) ||
      (s.batch?.batchNumber && s.batch.batchNumber.toLowerCase().includes(term)) ||
      (wh?.name && wh.name.toLowerCase().includes(term))
    );
  }, [warehouseStock, term, selectedWarehouseForStock, warehouses]);

  const grnPaginated = paginate(filteredGrns, grnPage, ITEMS_PER_PAGE);
  const supplierPaginated = paginate(filteredSuppliers, supplierPage, ITEMS_PER_PAGE);
  const warehousePaginated = paginate(filteredWarehouses, warehousePage, ITEMS_PER_PAGE);
  const stockPaginated = paginate(filteredWarehouseStock, stockPage, ITEMS_PER_PAGE);

  const focusTableResults = useCallback(() => {
    const firstRow = tableContainerRef.current?.querySelector('tbody tr');
    if (firstRow) { firstRow.setAttribute?.('tabindex', '0'); firstRow.focus?.(); }
  }, []);

  const currentData = activeTab === 'grn_list' ? grnPaginated.data : activeTab === 'suppliers' ? supplierPaginated.data : activeTab === 'warehouses' ? warehousePaginated.data : [];
  const selectedItem = selectedIndex >= 0 && selectedIndex < currentData.length ? currentData[selectedIndex] : null;

  useEffect(() => {
    setSelectedIndex(-1);
  }, [activeTab]);

  useEffect(() => {
    const onKey = (e) => {
      const target = e.target;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT') return;
      if (openDialog || viewDialog || showSupplierModal || openWarehouseDialog) {
        if (e.key === 'Escape') { e.preventDefault(); setViewDialog(false); setOpenDialog(false); setShowSupplierModal(false); setOpenWarehouseDialog(false); }
        return;
      }
      if (currentData.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => Math.min(prev + 1, currentData.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => Math.max(prev - 1, 0));
      } else if (e.key === 'Enter' || e.key.toLowerCase() === 'v' || e.key.toLowerCase() === 'e') {
        e.preventDefault();
        if (selectedItem) {
          if (activeTab === 'grn_list') handleEditGRN(selectedItem);
          else if (activeTab === 'suppliers') handleSupplierEdit(selectedItem);
          else if (activeTab === 'warehouses') handleOpenWarehouseDialog(selectedItem);
        }
      } else if (e.key === 'Delete' && canDelete && selectedItem) {
        e.preventDefault();
        if (activeTab === 'grn_list') handleDeleteGRN(selectedItem.id);
        else if (activeTab === 'suppliers') handleSupplierDelete(selectedItem.id);
        else if (activeTab === 'warehouses') handleWarehouseDelete(selectedItem.id);
      } else if (e.key === 'Escape') {
        setSelectedIndex(-1);
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [activeTab, currentData, selectedIndex, selectedItem, openDialog, viewDialog, showSupplierModal, openWarehouseDialog, canDelete]);

  return (
    <div className="enhanced-grn-management" style={{ display: 'flex', minHeight: embedMode ? 'auto' : 'calc(100vh - 80px)', gap: 0 }}>
      {alert.show && (
        <div className={`alert alert-${alert.severity}`} style={{ position: 'fixed', top: '70px', right: '20px', zIndex: 9999 }}>
          {alert.message}
          <button onClick={() => setAlert({ show: false, message: '', severity: 'success' })}>×</button>
        </div>
      )}

      {!embedMode && (
      <aside className="grn-left-menu" style={{ width: '220px', minWidth: '220px', background: 'var(--secondary)', borderRight: '1px solid var(--border-light)', padding: '16px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <h3 style={{ margin: '0 0 12px 0', fontSize: '0.95rem', color: 'var(--text-muted)' }}>{t('grn.title')}</h3>
        {MENU_ITEMS.map((m, i) => (
          <button
            key={m.id}
            className={`btn ${activeTab === m.id ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setActiveTab(m.id)}
            style={{ justifyContent: 'flex-start', textAlign: 'left', padding: '10px 14px' }}
          >
            {t(m.labelKey)}
            <kbd style={{ marginLeft: 'auto', fontSize: '10px', opacity: 0.8 }}>Alt+{m.key}</kbd>
          </button>
        ))}
      </aside>
      )}

      <div style={{ flex: 1, padding: embedMode ? '0 0 20px 0' : '20px', overflow: 'auto' }}>
        <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <h2 style={{ margin: 0 }}>{t(MENU_ITEMS.find(m => m.id === activeTab)?.labelKey || 'grn.title')}</h2>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          {(activeTab === 'grn_list' || activeTab === 'suppliers' || activeTab === 'warehouses' || activeTab === 'stock') && (
            <GlobalSearchBar
              value={searchTerm}
              onChange={setSearchTerm}
              onClear={() => setSearchTerm('')}
              onArrowDown={focusTableResults}
              inputRef={searchInputRef}
              placeholder={t('search.placeholder')}
            />
          )}
          {activeTab === 'grn_list' && (
            <>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                Shortcuts: F8 (New), F10 (Save), Esc (Close), ALT+C (Copy), ALT+P (Focus Price)
              </div>
              <button
                data-pos-action="add-new"
                className="btn btn-primary"
                onClick={handleOpenDialog}
              >
                {t('warehouse.receiveStock') || 'Receive Stock'} / {t('grn.newGRN')} <kbd>F8</kbd>
              </button>
            </>
          )}
          {activeTab === 'suppliers' && (
            <button data-pos-action="add-new" className="btn btn-primary" onClick={() => { setEditingSupplier(null); setNewSupplier({ name: '', contactPerson: '', phone: '', email: '', address: '' }); setShowSupplierModal(true); }}>
              {t('suppliers.newSupplier') || 'New Supplier'}
            </button>
          )}
          {activeTab === 'warehouses' && (
            <button data-pos-action="add-new" className="btn btn-primary" onClick={() => handleOpenWarehouseDialog()}>
              {t('warehouse.add') || 'Add Warehouse'} <kbd>F8</kbd>
            </button>
          )}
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

        {(activeTab === 'grn_list' || activeTab === 'suppliers' || activeTab === 'warehouses') && <DataActionsShortcutsBar showDelete={canDelete} />}
        <div className="table-container" ref={tableContainerRef} style={{ marginTop: '16px' }}>
        {activeTab === 'grn_list' ? (
        <>
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>{t('grn.grnNumber')}</th>
              <th>{t('grn.supplier')}</th>
              <th>{t('grn.items')}</th>
              <th>{t('grn.quantity')}</th>
              <th>{t('grn.totalCost')}</th>
              <th>{t('grn.status')}</th>
              <th>{t('grn.receivedDate')}</th>
              <th>{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {grnPaginated.data.length > 0 ? (
              grnPaginated.data.map((grn, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                <tr key={grn.id} tabIndex={idx === 0 ? 0 : -1} data-row-index={idx} onClick={() => setSelectedIndex(idx)} style={{ backgroundColor: isSelected ? 'var(--primary-subtle)' : 'transparent', cursor: 'pointer' }}>
                  <td>{grn.id}</td>
                  <td>{grn.grnNumber}</td>
                  <td>{grn.supplier?.name || 'N/A'}</td>
                  <td>{grn.totalItems}</td>
                  <td>{grn.totalQuantity}</td>
                  <td>{formatCurrency(toNumber(grn.totalCost), settings?.currency || 'LKR')}</td>
                  <td>
                    <span className={`badge ${grn.status === 'received' ? 'badge-success' : grn.status === 'pending' ? 'badge-warning' : 'badge-secondary'}`}>
                      {grn.status || 'unknown'}
                    </span>
                  </td>
                  <td>{grn.receivedDate ? new Date(grn.receivedDate).toLocaleDateString() : 'N/A'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      <button className="btn btn-sm btn-outline-primary" onClick={() => handleViewGRN(grn)} title={t('common.view') + ' (V)'}>{t('common.view')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>V</kbd></button>
                      <button className="btn btn-sm btn-outline-primary" onClick={() => handleEditGRN(grn)} disabled={grn.status === 'cancelled'} title={t('common.edit') + ' (E)'}>{t('common.edit')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>E</kbd></button>
                      {canDelete && <button className="btn btn-sm btn-outline-danger" onClick={() => handleDeleteGRN(grn.id)} disabled={grn.status === 'cancelled'} title={t('common.delete') + ' (Del)'}>{t('common.delete')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>Del</kbd></button>}
                      <button className="btn btn-sm btn-outline-primary" onClick={() => handlePrintGRN(grn)} title={t('common.print')}>{t('common.print')}</button>
                    </div>
                  </td>
                </tr>
              );})
            ) : (
              <tr><td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>{grns?.length ? t('messages.noData') : 'Loading...'}</td></tr>
            )}
          </tbody>
        </table>
        {grnPaginated.totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
            <button className="btn btn-sm btn-outline-primary" disabled={grnPage <= 1} onClick={() => setGrnPage(p => p - 1)}>« {t('common.prev')}</button>
            <span>{t('common.page')} {grnPage} / {grnPaginated.totalPages}</span>
            <button className="btn btn-sm btn-outline-primary" disabled={grnPage >= grnPaginated.totalPages} onClick={() => setGrnPage(p => p + 1)}>{t('common.next')} »</button>
          </div>
        )}
        </>
        ) : activeTab === 'suppliers' ? (
        <>
        <table className="data-table">
            <thead><tr><th>{t('suppliers.supplierName')}</th><th>{t('suppliers.contactPerson')}</th><th>{t('suppliers.phone')}</th><th>{t('suppliers.email')}</th><th>{t('suppliers.address')}</th><th>{t('common.actions')}</th></tr></thead>
            <tbody>
                {supplierPaginated.data.length > 0 ? supplierPaginated.data.map((s, idx) => {
                    const isSelected = idx === selectedIndex;
                    return (
                    <tr key={s.id} tabIndex={idx === 0 ? 0 : -1} data-row-index={idx} onClick={() => setSelectedIndex(idx)} style={{ backgroundColor: isSelected ? 'var(--primary-subtle)' : 'transparent', cursor: 'pointer' }}>
                        <td>{s.name}</td><td>{s.contactPerson || '-'}</td><td>{s.phone || '-'}</td><td>{s.email || '-'}</td><td>{s.address || '-'}</td>
                        <td>
                            <button className="btn btn-sm btn-outline-primary" onClick={() => handleSupplierEdit(s)} title="V/E">{t('common.edit')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>E</kbd></button>
                            {canDelete && <button className="btn btn-sm btn-outline-danger" onClick={() => handleSupplierDelete(s.id)} style={{ marginLeft: '4px' }} title="Del">{t('common.delete')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>Del</kbd></button>}
                        </td>
                    </tr>
                );}) : (
                    <tr><td colSpan="6" style={{ textAlign: 'center', padding: '40px' }}>{t('suppliers.noSuppliers')}</td></tr>
                )}
            </tbody>
        </table>
        {supplierPaginated.totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
            <button className="btn btn-sm btn-outline-primary" disabled={supplierPage <= 1} onClick={() => setSupplierPage(p => p - 1)}>« {t('common.prev')}</button>
            <span>{t('common.page')} {supplierPage} / {supplierPaginated.totalPages}</span>
            <button className="btn btn-sm btn-outline-primary" disabled={supplierPage >= supplierPaginated.totalPages} onClick={() => setSupplierPage(p => p + 1)}>{t('common.next')} »</button>
          </div>
        )}
        </>
        ) : activeTab === 'warehouses' ? (
        <>
        <table className="data-table">
            <thead><tr><th>{t('common.name')}</th><th>{t('common.location')}</th><th>{t('common.type')}</th><th>{t('warehouse.parent')}</th><th>{t('common.actions')}</th></tr></thead>
            <tbody>
                {warehousePaginated.data.map((w, idx) => {
                    const isSelected = idx === selectedIndex;
                    return (
                    <tr key={w.id} tabIndex={idx === 0 ? 0 : -1} data-row-index={idx} onClick={() => setSelectedIndex(idx)} style={{ ...(w.parentId ? { backgroundColor: isSelected ? 'var(--primary-subtle)' : 'var(--secondary)' } : { backgroundColor: isSelected ? 'var(--primary-subtle)' : 'transparent' }), cursor: 'pointer' }}>
                        <td style={w.parentId ? { paddingLeft: '24px' } : {}}>{w.parentId ? '↳ ' : ''}<strong>{w.name}</strong></td>
                        <td>{w.location || '-'}</td><td>{w.type}</td>
                        <td>{w.parentWarehouse?.name || '-'}</td>
                        <td>
                            <button className="btn btn-sm btn-outline-primary" onClick={() => handleOpenWarehouseDialog(w)} title="V/E">{t('common.edit')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>E</kbd></button>
                            {canDelete && <button className="btn btn-sm btn-outline-danger" onClick={() => handleWarehouseDelete(w.id)} style={{ marginLeft: '4px' }} title="Del">{t('common.delete')} <kbd style={{ fontSize: 10, padding: '1px 4px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--bg-main)', fontWeight: 600 }}>Del</kbd></button>}
                        </td>
                    </tr>
                );})}
                {warehouses.length === 0 && <tr><td colSpan="5" style={{ textAlign: 'center', padding: '20px' }}>{t('messages.noData')}</td></tr>}
            </tbody>
        </table>
        {warehousePaginated.totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
            <button className="btn btn-sm btn-outline-primary" disabled={warehousePage <= 1} onClick={() => setWarehousePage(p => p - 1)}>« {t('common.prev')}</button>
            <span>{t('common.page')} {warehousePage} / {warehousePaginated.totalPages}</span>
            <button className="btn btn-sm btn-outline-primary" disabled={warehousePage >= warehousePaginated.totalPages} onClick={() => setWarehousePage(p => p + 1)}>{t('common.next')} »</button>
          </div>
        )}
        </>
        ) : activeTab === 'transfers' ? (
        <div className="card" style={{ padding: '20px', borderRadius: '8px', boxShadow: 'var(--shadow-md)', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)' }}>
            <h3 style={{ margin: '0 0 1rem 0', color: 'var(--text-main)' }}>{t('warehouse.newTransfer')}</h3>
            <div style={{ display: 'flex', gap: '20px', marginBottom: '20px', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '200px' }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)' }}>{t('warehouse.source')}</label>
                    <select value={transferData.sourceWarehouseId} onChange={(e) => setTransferData({ ...transferData, sourceWarehouseId: e.target.value })} style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', background: 'var(--bg-card)', color: 'var(--text-main)' }}>
                        <option value="">{t('warehouse.selectSource')}</option>
                        {warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select>
                </div>
                <div style={{ flex: 1, minWidth: '200px' }}>
                    <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)' }}>{t('warehouse.destination')}</label>
                    <select value={transferData.destinationWarehouseId} onChange={(e) => setTransferData({ ...transferData, destinationWarehouseId: e.target.value })} style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', background: 'var(--bg-card)', color: 'var(--text-main)' }}>
                        <option value="">{t('warehouse.selectDestination')}</option>
                        {warehouses.map(w => <option key={w.id} value={w.id} disabled={parseInt(transferData.sourceWarehouseId) === w.id}>{w.name}</option>)}
                    </select>
                </div>
            </div>
            <div><h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--text-main)' }}>{t('common.items')}</h4>
            <button className="btn btn-outline-primary" onClick={() => setIsTransferProductSearchOpen(true)} disabled={!transferData.sourceWarehouseId}>+ {t('grn.searchProduct') || 'Search Product'}</button>
            <table className="data-table" style={{ marginTop: '10px' }}>
                <thead><tr><th>{t('common.product')}</th><th>{t('common.quantity')}</th><th></th></tr></thead>
                <tbody>
                    {transferData.items.map((item, i) => (
                        <tr key={i}><td style={{ color: 'var(--text-main)' }}>{item.productName} ({item.barcode})</td>
                        <td><input type="number" min="0.001" step="0.001" value={item.quantity} onChange={(e) => handleTransferItemChange(i, 'quantity', e.target.value)} style={{ width: '100px', padding: '6px 10px', borderRadius: '6px', border: '1px solid var(--border-light)', background: 'var(--bg-card)', color: 'var(--text-main)' }} /></td>
                        <td><button className="btn btn-sm btn-outline-danger" onClick={() => handleRemoveTransferItem(i)}>×</button></td></tr>
                    ))}
                    {transferData.items.length === 0 && <tr><td colSpan="3" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>{t('messages.noItems')}</td></tr>}
                </tbody>
            </table>
            <div style={{ marginTop: '20px', textAlign: 'right' }}>
                <button data-pos-action="save" className="btn btn-primary" onClick={handleTransferSubmit} disabled={!transferData.items.length || !transferData.sourceWarehouseId || !transferData.destinationWarehouseId}>
                    {t('warehouse.confirmTransfer')} <kbd>F10</kbd>
                </button>
            </div>
            </div>
        </div>
        ) : activeTab === 'stock' ? (
        <div>
            <div style={{ marginBottom: '20px', display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                <label>{t('warehouse.filterByWarehouse')}:</label>
                <select value={selectedWarehouseForStock} onChange={(e) => setSelectedWarehouseForStock(e.target.value)} style={{ maxWidth: '300px', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-light)' }}>
                    <option value="">{t('warehouse.select')}</option>
                    {warehouses.map(w => <option key={w.id} value={w.id}>{w.parentWarehouse ? '↳ ' : ''}{w.name} {w.location ? `(${w.location})` : ''}</option>)}
                </select>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><input type="checkbox" checked={lowStockFilter} onChange={(e) => setLowStockFilter(e.target.checked)} />{t('warehouse.lowStockAlerts')}</label>
            </div>
            {loadingStock ? <div style={{ textAlign: 'center', padding: '20px' }}>{t('common.loading')}</div> : (
            <>
            <table className="data-table">
                <thead><tr><th>{t('common.product')}</th><th>{t('common.batch')}</th><th>{t('common.quantity')}</th></tr></thead>
                <tbody>
                    {stockPaginated.data.map((stock, idx) => {
                        const isLow = parseFloat(stock.quantity) <= (parseFloat(stock.product?.minStockLevel) || 0);
                        return <tr key={stock.id} tabIndex={idx === 0 ? 0 : -1} data-row-index={idx} style={isLow ? { backgroundColor: 'var(--danger-subtle)' } : {}}>
                            <td>{stock.product?.name} ({stock.product?.barcode}) {isLow && <span className="badge badge-danger" style={{ marginLeft: '8px', fontSize: '0.75em' }}>{t('products.lowStock')}</span>}</td>
                            <td>{stock.batch?.batchNumber || '-'}</td>
                            <td style={{ fontWeight: 'bold', color: stock.quantity <= 0 ? 'var(--danger)' : 'inherit' }}>{stock.quantity}</td>
                        </tr>;
                    })}
                    {filteredWarehouseStock.length === 0 && selectedWarehouseForStock && <tr><td colSpan="3" style={{ textAlign: 'center', padding: '20px' }}>{warehouseStock.length ? t('messages.noData') : t('common.loading')}</td></tr>}
                    {!selectedWarehouseForStock && <tr><td colSpan="3" style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>{t('warehouse.selectToViewStock')}</td></tr>}
                </tbody>
            </table>
            {stockPaginated.totalPages > 1 && selectedWarehouseForStock && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
                <button className="btn btn-sm btn-outline-primary" disabled={stockPage <= 1} onClick={() => setStockPage(p => p - 1)}>« {t('common.prev')}</button>
                <span>{t('common.page')} {stockPage} / {stockPaginated.totalPages}</span>
                <button className="btn btn-sm btn-outline-primary" disabled={stockPage >= stockPaginated.totalPages} onClick={() => setStockPage(p => p + 1)}>{t('common.next')} »</button>
              </div>
            )}
            </>
            )}
        </div>
        ) : null}
      </div>
      </div>

      {openDialog && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '95vw', width: '900px' }}>
            <div className="modal-header">
              <h3>{editingGRN ? t('grn.editTitle') : t('grn.createTitle')}</h3>
              <button className="modal-close" onClick={handleCloseDialog}>×</button>
            </div>
            <div className="modal-body" style={{ maxHeight: '75vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                {/* Top dropdown row - same style as bulk add */}
                <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: '1.25rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                    <span>{t('grn.supplierName') || 'Supplier name'} *</span>
                    <select
                      name="supplierId"
                      value={formData.supplierId}
                      onChange={handleInputChange}
                      required
                      ref={nameInputRef}
                      className="modern-input"
                      style={{ padding: '6px 10px', minWidth: 180 }}
                    >
                      <option value="">{t('grn.selectSupplier') || 'Select Supplier'}</option>
                      {suppliers.map(supplier => (
                        <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" onClick={() => setShowSupplierModal(true)} className="btn btn-sm btn-outline-primary" style={{ padding: '4px 10px', fontSize: '0.8125rem' }}>+ {t('grn.newSupplier') || 'New Supplier'}</button>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                    <span>{t('warehouse.destination') || 'Warehouse'}:</span>
                    <select name="warehouseId" value={formData.warehouseId} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', minWidth: 160 }}>
                      <option value="">{t('warehouse.selectWarehouse') || 'Select Warehouse'}</option>
                      {warehouseList.map(warehouse => (
                        <option key={warehouse.id} value={warehouse.id}>{warehouse.name} {warehouse.location ? `(${warehouse.location})` : ''}</option>
                      ))}
                    </select>
                  </label>
                  {warehouses.length === 0 && (
                    <small style={{ color: 'var(--error)' }}>{t('warehouse.addFirst') || 'Add a warehouse first'}</small>
                  )}
                </div>
                {/* Second row: PO, Invoice, Delivery Note, Notes */}
                <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                    <span style={{ minWidth: '80px' }}>{t('grn.purchaseOrder')}</span>
                    <input type="text" name="purchaseOrderId" value={formData.purchaseOrderId} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', width: 120 }} />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                    <span style={{ minWidth: '70px' }}>{t('grn.invoiceNo')}</span>
                    <input type="text" name="invoiceNumber" value={formData.invoiceNumber} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', width: 120 }} />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                    <span style={{ minWidth: '75px' }}>{t('grn.deliveryNote')}</span>
                    <input type="text" name="deliveryNote" value={formData.deliveryNote} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', width: 120 }} />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', flex: 1, minWidth: 120 }}>
                    <span>{t('grn.notes')}</span>
                    <input type="text" name="notes" value={formData.notes} onChange={handleInputChange} className="modern-input" style={{ padding: '6px 10px', flex: 1 }} placeholder={t('grn.notesOptional') || 'Optional'} />
                  </label>
                </div>

                {/* Items table - fixed header like bulk add */}
                <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', marginTop: '8px' }}>
                  <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <h4 style={{ margin: 0, fontSize: '1rem' }}>{t('grn.items')}</h4>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="btn btn-outline-primary" onClick={addItem} style={{ padding: '4px 12px', fontSize: '0.8125rem' }}>+ {t('common.add')} {t('grn.items')} <kbd style={{ fontSize: 10 }}>Alt+N</kbd></button>
                      <button type="button" className="btn btn-outline-secondary" onClick={copyPreviousGRN} style={{ padding: '4px 12px', fontSize: '0.8125rem' }}>{t('grn.copyLastGRN')} Alt+C</button>
                    </div>
                  </div>
                  {/* Fixed header table - same column widths as body */}
                  <div style={{ flexShrink: 0, overflow: 'hidden', border: '1px solid var(--border-light)', borderBottom: 'none', borderTopLeftRadius: 'var(--radius-md)', borderTopRightRadius: 'var(--radius-md)', background: 'var(--bg-card)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', minWidth: '800px' }}>
                      <thead>
                        <tr style={{ borderBottom: '2px solid var(--border-light)' }}>
                          <th style={{ padding: 8, width: '22%', textAlign: 'left', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('products.productName')} *</th>
                          <th style={{ padding: 8, width: '10%', textAlign: 'right', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('grn.quantity')}</th>
                          <th style={{ padding: 8, width: '12%', textAlign: 'right', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('products.costPrice')}</th>
                          <th style={{ padding: 8, width: '12%', textAlign: 'right', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('products.sellingPrice')}</th>
                          <th style={{ padding: 8, width: '12%', textAlign: 'left', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('warehouse.batchNo') || 'Batch'}</th>
                          <th style={{ padding: 8, width: '12%', textAlign: 'left', fontSize: '0.75rem', textTransform: 'uppercase' }}>{t('warehouse.expiryDate') || 'Expiry'}</th>
                          <th style={{ padding: 8, width: '8%', textAlign: 'center', fontSize: '0.75rem', textTransform: 'uppercase' }}></th>
                        </tr>
                      </thead>
                    </table>
                  </div>
                  <div style={{ flex: 1, minHeight: 200, overflow: 'auto', border: '1px solid var(--border-light)', borderTop: 'none', borderBottomLeftRadius: 'var(--radius-md)', borderBottomRightRadius: 'var(--radius-md)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', minWidth: '800px' }}>
                      <tbody>
                        {formData.items.map((item, index) => {
                          const productBatches = getProductBatches(item.productId);
                          const prod = products.find(p => p.id === Number(item.productId));
                          const unitLabel = prod ? (prod.baseUnit?.shortName || prod.unit || 'pcs') : '';
                          return (
                            <tr key={index} style={{ borderBottom: '1px solid var(--border-light)' }}>
                              <td style={{ padding: 6, width: '22%', verticalAlign: 'middle' }}>
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                  <select
                                    value={item.productId}
                                    onChange={(e) => handleItemChange(index, 'productId', e.target.value)}
                                    required
                                    className="modern-input"
                                    style={{ flex: 1, minWidth: 0, padding: '6px 8px' }}
                                  >
                                    <option value="">{t('grn.selectOrSearch') || 'Select Product'}</option>
                                    {products.map(product => (
                                      <option key={product.id} value={product.id}>{product.name} {product.barcode ? `(${product.barcode})` : ''}</option>
                                    ))}
                                  </select>
                                  <button type="button" className="btn btn-outline-primary" onClick={() => { setProductSearchForIndex(index); setIsProductSearchOpen(true); }} style={{ padding: '4px 8px', fontSize: '0.75rem', whiteSpace: 'nowrap' }} title={t('grn.searchProduct')}>{t('grn.searchProduct') || 'Search'}</button>
                                </div>
                                {productBatches.length > 0 && (
                                  <div style={{ marginTop: 4, fontSize: '11px', color: 'var(--text-muted)' }}>
                                    {productBatches.length} batch(es). Last: {productBatches[0]?.batchNumber}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: 6, width: '10%', textAlign: 'right' }}>
                                <input type="number" value={item.quantityReceived} onChange={(e) => handleItemChange(index, 'quantityReceived', e.target.value)} required className="modern-input" style={{ width: '100%', padding: '6px', textAlign: 'right', boxSizing: 'border-box' }} placeholder={unitLabel} title={unitLabel} />
                              </td>
                              <td style={{ padding: 6, width: '12%', textAlign: 'right' }}>
                                <input type="number" step="0.01" value={item.unitCost} onChange={(e) => handleItemChange(index, 'unitCost', e.target.value)} required className="modern-input" style={{ width: '100%', padding: '6px', textAlign: 'right', boxSizing: 'border-box' }} />
                              </td>
                              <td style={{ padding: 6, width: '12%', textAlign: 'right' }}>
                                <input type="number" step="0.01" value={item.sellingPrice} onChange={(e) => handleItemChange(index, 'sellingPrice', e.target.value)} ref={(el) => sellingPriceRefs.current[index] = el} className="modern-input highlight-input" style={{ width: '100%', padding: '6px', textAlign: 'right', boxSizing: 'border-box' }} />
                              </td>
                              <td style={{ padding: 6, width: '12%' }}>
                                <input type="text" value={item.batchNumber} onChange={(e) => handleItemChange(index, 'batchNumber', e.target.value)} className="modern-input" style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} placeholder={t('warehouse.batchNoOptional') || 'Optional'} />
                              </td>
                              <td style={{ padding: 6, width: '12%' }}>
                                <input type="date" value={item.expiryDate || ''} onChange={(e) => handleItemChange(index, 'expiryDate', e.target.value)} className="modern-input" style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} />
                              </td>
                              <td style={{ padding: 6, width: '8%', textAlign: 'center' }}>
                                {formData.items.length > 1 && (
                                  <button type="button" className="btn btn-outline-danger" onClick={() => removeItem(index)} style={{ padding: '4px 8px', fontSize: '0.75rem' }} title={t('common.delete')}>×</button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="modal-footer" style={{ flexShrink: 0, marginTop: '12px' }}>
                  <button type="button" data-pos-action="cancel" className="btn btn-secondary" onClick={handleCloseDialog}>{t('common.close')} <kbd>Esc</kbd></button>
                  <button type="submit" data-pos-action="save" className="btn btn-primary" disabled={grnSubmitting}>{grnSubmitting ? t('common.loading') : t('grn.saveGRN')} <kbd>F10</kbd></button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {viewDialog && viewingGRN && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '800px' }}>
            <div className="modal-header">
              <h3>{t('grn.viewTitle') || 'GRN'} - {viewingGRN.grnNumber}</h3>
              <button className="modal-close" onClick={() => { setViewDialog(false); setViewingGRN(null); }}>×</button>
            </div>
            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
                <div><strong>{t('grn.supplier')}:</strong> {viewingGRN.supplier?.name || '-'}</div>
                <div><strong>{t('grn.receivedDate')}:</strong> {viewingGRN.receivedDate ? new Date(viewingGRN.receivedDate).toLocaleDateString() : '-'}</div>
                <div><strong>{t('grn.status')}:</strong> <span className={`badge ${viewingGRN.status === 'received' ? 'badge-success' : viewingGRN.status === 'pending' ? 'badge-warning' : 'badge-secondary'}`}>{viewingGRN.status}</span></div>
                <div><strong>{t('grn.totalCost')}:</strong> {formatCurrency(toNumber(viewingGRN.totalCost), settings?.currency || 'LKR')}</div>
              </div>
              <table className="data-table">
                <thead><tr><th>{t('common.product')}</th><th>{t('grn.quantity')}</th><th>{t('products.costPrice')}</th><th>{t('products.sellingPrice')}</th><th>{t('grn.totalCost')}</th></tr></thead>
                <tbody>
                  {(viewingGRN.items || []).map((it, i) => (
                    <tr key={i}>
                      <td>{it.product?.name || '-'} ({it.product?.barcode || '-'})</td>
                      <td>{it.quantityReceived} {it.product?.unit || it.product?.baseUnit?.shortName || 'pcs'}</td>
                      <td>{formatCurrency(toNumber(it.unitCost), settings?.currency || 'LKR')}</td>
                      <td>{it.sellingPrice != null && it.sellingPrice !== '' ? formatCurrency(toNumber(it.sellingPrice), settings?.currency || 'LKR') : '—'}</td>
                      <td>{formatCurrency((it.quantityReceived || 0) * (it.unitCost || 0), settings?.currency || 'LKR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="modal-footer" style={{ justifyContent: 'flex-end', marginTop: '20px', gap: '8px' }}>
                <button className="btn btn-primary" onClick={() => handlePrintGRN(viewingGRN)}>{t('common.print')}</button>
                <button className="btn btn-secondary" onClick={() => { setViewDialog(false); setViewingGRN(null); }}>{t('common.close')}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showSupplierModal && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>{editingSupplier ? t('common.edit') + ' ' + t('common.suppliers') : t('suppliers.newSupplier')}</h3>
              <button className="modal-close" onClick={() => { setShowSupplierModal(false); setEditingSupplier(null); }}>×</button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleSupplierSubmit}>
                <div className="form-group">
                  <label>Supplier Name *</label>
                  <input
                    type="text"
                    value={newSupplier.name}
                    onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })}
                    required
                    autoFocus
                    style={{ width: '100%', padding: '8px', border: '1px solid var(--border-light)', borderRadius: '4px' }}
                  />
                </div>
                <div className="form-group">
                  <label>Contact Person</label>
                  <input
                    type="text"
                    value={newSupplier.contactPerson}
                    onChange={(e) => setNewSupplier({ ...newSupplier, contactPerson: e.target.value })}
                    style={{ width: '100%', padding: '8px', border: '1px solid var(--border-light)', borderRadius: '4px' }}
                  />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input
                    type="text"
                    value={newSupplier.phone}
                    onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })}
                    style={{ width: '100%', padding: '8px', border: '1px solid var(--border-light)', borderRadius: '4px' }}
                  />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input
                    type="email"
                    value={newSupplier.email}
                    onChange={(e) => setNewSupplier({ ...newSupplier, email: e.target.value })}
                    style={{ width: '100%', padding: '8px', border: '1px solid var(--border-light)', borderRadius: '4px' }}
                  />
                </div>
                <div className="form-group">
                  <label>Address</label>
                  <textarea
                    value={newSupplier.address}
                    onChange={(e) => setNewSupplier({ ...newSupplier, address: e.target.value })}
                    rows="2"
                    style={{ width: '100%', padding: '8px', border: '1px solid var(--border-light)', borderRadius: '4px' }}
                  />
                </div>
                <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button type="button" data-pos-action="cancel" className="btn btn-secondary" onClick={() => { setShowSupplierModal(false); setEditingSupplier(null); }}>{t('common.cancel')} <kbd>Esc</kbd></button>
                  <button type="submit" data-pos-action="save" className="btn btn-primary" disabled={supplierSaving}>{supplierSaving ? t('common.loading') : (editingSupplier ? t('common.save') : t('suppliers.newSupplier'))} <kbd>F10</kbd></button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {isProductSearchOpen && (
        <ProductSearchModal
          isOpen={isProductSearchOpen}
          onClose={() => { setProductSearchForIndex(null); setIsProductSearchOpen(false); }}
          onAddProduct={handleAddProductFromSearch}
          quantity={1}
        />
      )}
      {isTransferProductSearchOpen && (
        <ProductSearchModal
          isOpen={isTransferProductSearchOpen}
          onClose={() => setIsTransferProductSearchOpen(false)}
          onAddProduct={handleAddProductToTransfer}
          quantity={1}
        />
      )}

      {openWarehouseDialog && (
        <div className="modal-overlay">
          <div className="modal-container" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>{editingWarehouse ? t('warehouse.edit') : t('warehouse.add')}</h3>
              <button className="modal-close" onClick={() => setOpenWarehouseDialog(false)}>×</button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleWarehouseSubmit}>
                <div className="form-group">
                  <label>{t('common.name')} *</label>
                  <input type="text" name="name" value={warehouseFormData.name} onChange={handleWarehouseInputChange} required style={{ width: '100%', padding: '8px', border: '1px solid var(--border-light)', borderRadius: '4px' }} />
                </div>
                <div className="form-group">
                  <label>{t('common.location')}</label>
                  <input type="text" name="location" value={warehouseFormData.location} onChange={handleWarehouseInputChange} style={{ width: '100%', padding: '8px', border: '1px solid var(--border-light)', borderRadius: '4px' }} />
                </div>
                <div className="form-group">
                  <label>{t('common.type')}</label>
                  <select name="type" value={warehouseFormData.type} onChange={handleWarehouseInputChange} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-light)' }}>
                    <option value="Store">Store</option>
                    <option value="Shop">Shop</option>
                    <option value="Warehouse">Warehouse</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>{t('warehouse.parent')}</label>
                  <select name="parentId" value={warehouseFormData.parentId} onChange={handleWarehouseInputChange} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid var(--border-light)' }}>
                    <option value="">{t('common.none')}</option>
                    {warehouses.filter(w => w.id !== editingWarehouse?.id).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </div>
                <div className="modal-footer">
                  <button type="button" data-pos-action="cancel" className="btn btn-secondary" onClick={() => setOpenWarehouseDialog(false)}>{t('common.close')} <kbd>Esc</kbd></button>
                  <button type="submit" data-pos-action="save" className="btn btn-primary">{t('common.save')} <kbd>F10</kbd></button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EnhancedGRNManagement;
