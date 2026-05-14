import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useSalesState } from '../context/SalesContext';
import { useAuth } from '../context/AuthContext';
import { formatCurrency } from '../utils/currency';
import { useSettings } from '../context/SettingsContext';
import { get, post, put } from '../utils/api';
import ManagerAuthorizationModal from './ManagerAuthorizationModal';
import EditRowModal from './EditRowModal';
import ReceiptPrinter from './ReceiptPrinter';
import SalesTransactionHistory from './SalesTransactionHistory';
import PaymentMethodModal from './PaymentMethodModal';
import WarehouseSelectionModal from './WarehouseSelectionModal';
import HelpDemoModal from './HelpDemoModal';
import PaymentModal from './PaymentModal';
import { registerPOSShortcuts, getPOSKeyboardHandler, isAnyPOSModalOpen } from '../utils/keyboardHandler';
import { getPaymentMethods, getDefaultPaymentMethodCode } from '../utils/paymentMethods';
import { getSalesTypes } from '../utils/salesTypes';
import UOMDropdown from './common/UOMDropdown';
import './SalesScreen.css';
import './ProductSearchModal.css';
import { useTranslation } from 'react-i18next';

/* Inline backgrounds so Quick Actions stay distinct after build (cache/CSS order/green brand theme). */
const QUICK_ACTION_INLINE = {
  history: {
    background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-dark) 100%)',
    color: '#fff',
  },
  help: {
    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    color: '#fff',
  },
  search: {
    background: 'linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)',
    color: '#fff',
  },
  quick: {
    background: 'var(--success)',
    color: '#fff',
  },
};

function quickActionBtnStyle(base, compact) {
  const fill = { WebkitTextFillColor: base.color, ...base };
  if (!compact) return fill;
  return {
    ...fill,
    minHeight: 26,
    paddingTop: 5,
    paddingBottom: 5,
    paddingLeft: 10,
    paddingRight: 10,
    fontSize: '0.72rem',
  };
}

const SalesScreen = ({ isOpen, onClose }) => {
  const { cart, addProduct, removeItem, updateItemQuantity, updateItemPrice, updateItemDiscount, clearCart, currentUserId, total, discount, netTotal, globalDiscount, updateGlobalDiscount, completeSale, mode, setMode, selectedWarehouseId, setSelectedWarehouse, getLineDiscount } = useSalesState();
  const { canChangeWarehouse, currentUser } = useAuth();
  const [suggestedItems, setSuggestedItems] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [scanAutocompleteProducts, setScanAutocompleteProducts] = useState([]);
  const [showScanAutocomplete, setShowScanAutocomplete] = useState(false);
  const [scanAutocompleteQuery, setScanAutocompleteQuery] = useState('');
  const [scanLoading, setScanLoading] = useState(false);
  const [productStockStatus, setProductStockStatus] = useState({}); // Track stock status for visual indicators
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isHelpDemoOpen, setIsHelpDemoOpen] = useState(false);
  const [isPaymentMethodOpen, setIsPaymentMethodOpen] = useState(false);
  const suggestionsRef = useRef(null);
  const scanAutocompleteRef = useRef(null);
  const [barcode, setBarcode] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [showReceipt, setShowReceipt] = useState(false);
  const [receiptData, setReceiptData] = useState(null);
  const [currentUserDetails, setCurrentUserDetails] = useState(null);
  const barcodeInputRef = useRef(null);
  const [focusedRow, setFocusedRow] = useState(-1);
  const [selectedRowIndex, setSelectedRowIndex] = useState(null);
  const [isEditRowModalOpen, setIsEditRowModalOpen] = useState(false);
  const [isReceiptPrinting, setIsReceiptPrinting] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState(getDefaultPaymentMethodCode);
  const [paymentMethodsList, setPaymentMethodsList] = useState(getPaymentMethods);
  const [salesType, setSalesType] = useState(() => {
    const list = getSalesTypes();
    const hasSales = list.some((x) => (x?.code || '').toString().toLowerCase() === 'sales');
    return hasSales ? 'sales' : (list[0]?.code || 'sales');
  });
  const [salesTypesList, setSalesTypesList] = useState(getSalesTypes);
  const [isProcessing, setIsProcessing] = useState(false);
  const [topSellingProducts, setTopSellingProducts] = useState([]);
  const overallDiscountRef = useRef(null);
  const salesTypeSelectRef = useRef(null);
  const [discountMode, setDiscountMode] = useState('fixed'); // 'fixed' | 'percentage'
  const [discountInput, setDiscountInput] = useState(0); // UI value reflecting mode
  const [allProducts, setAllProducts] = useState([]);
  const receiptModalRef = useRef(null);
  const receiptPrintRef = useRef(null);
  const cartTableContainerRef = useRef(null);

  const [cartPage, setCartPage] = useState(1);
  const [itemsPerCartPage, setItemsPerCartPage] = useState(5);
  const [isReturnMode, setIsReturnMode] = useState(false);
  const [showReturnReasonModal, setShowReturnReasonModal] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returnSubmitLoading, setReturnSubmitLoading] = useState(false);
  const [autocompleteSuggestions, setAutocompleteSuggestions] = useState([]);
  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [cartItemTimestamps, setCartItemTimestamps] = useState({}); // Track when items were added to cart
  const [barcodeScanTimestamps, setBarcodeScanTimestamps] = useState({}); // Track when barcodes were scanned
  const [scanPriceSuggestionMessage, setScanPriceSuggestionMessage] = useState(null); // After scan: show suggested vs product price when they differ
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentData, setPaymentData] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [showManagerAuthModal, setShowManagerAuthModal] = useState(false);
  const [pendingWarehouseChange, setPendingWarehouseChange] = useState(null);
  const [isWarehouseModalOpen, setIsWarehouseModalOpen] = useState(false);
  const [units, setUnits] = useState([]);
  const [unitConversions, setUnitConversions] = useState([]);

  const { settings } = useSettings();
  const DEFAULT_WAREHOUSE_ID = settings?.defaultWarehouseId || null;
  const { t } = useTranslation();
  const uiLabels = settings?.uiLabels && typeof settings.uiLabels === 'object' ? settings.uiLabels : {};
  const uiVisibility = settings?.uiVisibility && typeof settings.uiVisibility === 'object' ? settings.uiVisibility : {};
  const showSalesVehicleType = uiVisibility?.sales?.vehicleType !== false;
  const showSalesVehicleNumber = uiVisibility?.sales?.vehicleNumber !== false;
  const showSalesCurrentKm = uiVisibility?.sales?.currentKm !== false;
  const showSalesUnit = uiVisibility?.sales?.unit !== false;

  // Customer quick details (top of scan area)
  const [quickCustomerName, setQuickCustomerName] = useState('');
  const [quickCustomerPhone, setQuickCustomerPhone] = useState('');
  const [quickVehicleNumber, setQuickVehicleNumber] = useState('');
  const [quickVehicleOptions, setQuickVehicleOptions] = useState([]);
  const [quickVehicleTypeId, setQuickVehicleTypeId] = useState('');
  const [quickCurrentKm, setQuickCurrentKm] = useState('');
  const [vehicleTypes, setVehicleTypes] = useState([]);
  const [showVehicleSuggestions, setShowVehicleSuggestions] = useState(false);
  const [vehicleSuggestionIndex, setVehicleSuggestionIndex] = useState(-1);
  const vehicleSuggestionsRef = useRef(null);
  const [phoneSuggestions, setPhoneSuggestions] = useState([]);
  const [showPhoneSuggestions, setShowPhoneSuggestions] = useState(false);
  const [phoneSuggestionIndex, setPhoneSuggestionIndex] = useState(-1);
  const phoneSuggestionsRef = useRef(null);
  const [phoneInputFocused, setPhoneInputFocused] = useState(false);
  const suppressPhoneSuggestionsRef = useRef(false);

  const MOBILE_VEHICLE_MAP_KEY = 'pos_mobile_vehicle_map_v1';
  const VEHICLE_META_MAP_KEY = 'pos_vehicle_meta_v1';

  const normalizeMobile10 = useCallback((value) => {
    const digits = (value || '').toString().replace(/\D/g, '');
    return digits.slice(0, 10);
  }, []);

  const [lastAutoFilledPhone, setLastAutoFilledPhone] = useState('');

  // Auto-fill customer name by phone (POS)
  useEffect(() => {
    const phone10 = normalizeMobile10(quickCustomerPhone);
    if (phone10.length !== 10) {
      setLastAutoFilledPhone('');
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await get(`/customers/by-phone?phone=${encodeURIComponent(phone10)}`);
        if (!res?.success) return;
        const customer = res.data;
        if (customer?.name) {
          // Only overwrite if empty OR it was previously auto-filled for this phone
          setQuickCustomerName((prev) => {
            const prevTrim = (prev || '').toString().trim();
            if (!prevTrim || lastAutoFilledPhone === phone10) return customer.name;
            return prev;
          });
          setLastAutoFilledPhone(phone10);
        }
      } catch {
        // ignore
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [quickCustomerPhone, normalizeMobile10, lastAutoFilledPhone]);

  // Phone suggestions dropdown when typing 3+ digits
  useEffect(() => {
    const q = normalizeMobile10(quickCustomerPhone);
    if (suppressPhoneSuggestionsRef.current) {
      suppressPhoneSuggestionsRef.current = false;
      return;
    }
    if (q.length < 3) {
      setPhoneSuggestions([]);
      setShowPhoneSuggestions(false);
      setPhoneSuggestionIndex(-1);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await get(`/customers/phone-suggestions?q=${encodeURIComponent(q)}`);
        if (res?.success && Array.isArray(res.data)) {
          setPhoneSuggestions(res.data);
          setShowPhoneSuggestions(phoneInputFocused && res.data.length > 0);
          setPhoneSuggestionIndex(-1);
        } else {
          setPhoneSuggestions([]);
          setShowPhoneSuggestions(false);
        }
      } catch {
        setPhoneSuggestions([]);
        setShowPhoneSuggestions(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [quickCustomerPhone, normalizeMobile10, phoneInputFocused]);

  useEffect(() => {
    if (!showPhoneSuggestions) return;
    const onDocMouseDown = (e) => {
      if (!phoneSuggestionsRef.current) return;
      if (!phoneSuggestionsRef.current.contains(e.target)) {
        setShowPhoneSuggestions(false);
        setPhoneSuggestionIndex(-1);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [showPhoneSuggestions]);

  const pickPhoneSuggestion = useCallback((row) => {
    if (!row) return;
    const phone = normalizeMobile10(row.phone);
    suppressPhoneSuggestionsRef.current = true;
    if (phone) setQuickCustomerPhone(phone);
    if (row.name) setQuickCustomerName(row.name);
    setShowPhoneSuggestions(false);
    setPhoneSuggestionIndex(-1);
  }, [normalizeMobile10]);

  const getMobileVehicleMap = useCallback(() => {
    try {
      const raw = localStorage.getItem(MOBILE_VEHICLE_MAP_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }, []);

  const getVehicleMetaMap = useCallback(() => {
    try {
      const raw = localStorage.getItem(VEHICLE_META_MAP_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }, []);

  const saveVehicleMeta = useCallback((vehicleNumber, meta) => {
    const key = (vehicleNumber || '').toString().trim().toUpperCase();
    if (!key) return;
    try {
      const map = getVehicleMetaMap();
      map[key] = { ...(map[key] || {}), ...(meta || {}) };
      localStorage.setItem(VEHICLE_META_MAP_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }, [getVehicleMetaMap]);

  const loadVehicleMeta = useCallback((vehicleNumber) => {
    const key = (vehicleNumber || '').toString().trim().toUpperCase();
    if (!key) return null;
    const map = getVehicleMetaMap();
    return map[key] || null;
  }, [getVehicleMetaMap]);

  // Load vehicle types for dropdown
  useEffect(() => {
    get('/vehicle-types')
      .then((res) => {
        if (res?.success && Array.isArray(res.data)) setVehicleTypes(res.data);
        else setVehicleTypes([]);
      })
      .catch(() => setVehicleTypes([]));
  }, []);

  const selectedVehicleType = useMemo(() => {
    if (!quickVehicleTypeId) return null;
    return vehicleTypes.find((vt) => String(vt.id) === String(quickVehicleTypeId)) || null;
  }, [vehicleTypes, quickVehicleTypeId]);

  const computedNextServiceKm = useMemo(() => {
    // Allow Current KM = 0 (then Next Service KM = Default service KM)
    const currentKm = Number(quickCurrentKm);
    const defKm = Number(selectedVehicleType?.defaultServiceKm ?? selectedVehicleType?.default_service_km);
    if (!Number.isFinite(currentKm) || currentKm < 0) return '';
    if (!Number.isFinite(defKm) || defKm < 0) return '';
    if (String(quickCurrentKm || '').trim() === '' || !selectedVehicleType) return '';
    return String(Math.round(currentKm + defKm));
  }, [quickCurrentKm, selectedVehicleType]);

  const computedNextServiceDate = useMemo(() => {
    const months = Number(selectedVehicleType?.nextServiceMonths ?? selectedVehicleType?.next_service_months);
    if (!selectedVehicleType) return '';
    if (!Number.isFinite(months) || months <= 0) return '';
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() + months, now.getDate());
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }, [selectedVehicleType]);

  const saveVehicleForMobile = useCallback((mobile, vehicle) => {
    const m = normalizeMobile10(mobile);
    const v = (vehicle || '').toString().trim();
    if (!m || !v) return;
    try {
      const map = getMobileVehicleMap();
      const list = Array.isArray(map[m]) ? map[m] : [];
      const next = Array.from(new Set([v, ...list].filter(Boolean))).slice(0, 25);
      map[m] = next;
      localStorage.setItem(MOBILE_VEHICLE_MAP_KEY, JSON.stringify(map));
    } catch {
      // ignore storage errors
    }
  }, [getMobileVehicleMap, normalizeMobile10]);

  const removeVehicleForMobile = useCallback((mobile, vehicle) => {
    const m = normalizeMobile10(mobile);
    const v = (vehicle || '').toString().trim();
    if (!m || !v) return;
    try {
      const map = getMobileVehicleMap();
      const list = Array.isArray(map[m]) ? map[m] : [];
      const next = list.filter((x) => String(x).trim() !== v);
      map[m] = next;
      localStorage.setItem(MOBILE_VEHICLE_MAP_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }, [getMobileVehicleMap, normalizeMobile10]);

  useEffect(() => {
    const m = normalizeMobile10(quickCustomerPhone);
    if (!m) {
      setQuickVehicleOptions([]);
      return;
    }
    const map = getMobileVehicleMap();
    const list = Array.isArray(map[m]) ? map[m] : [];
    setQuickVehicleOptions(list);
  }, [quickCustomerPhone, getMobileVehicleMap, normalizeMobile10]);

  const filteredVehicleOptions = quickVehicleOptions.filter((v) => {
    const q = (quickVehicleNumber || '').toString().trim().toLowerCase();
    if (!q) return true;
    return v.toLowerCase().includes(q);
  });

  useEffect(() => {
    if (!showVehicleSuggestions) return;
    const onDocMouseDown = (e) => {
      if (!vehicleSuggestionsRef.current) return;
      if (!vehicleSuggestionsRef.current.contains(e.target)) {
        setShowVehicleSuggestions(false);
        setVehicleSuggestionIndex(-1);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [showVehicleSuggestions]);

  const formatVehicleNumber = useCallback((value) => {
    const raw = (value || '').toString().toUpperCase();
    // keep letters, numbers, and hyphen only
    const cleaned = raw.replace(/[^A-Z0-9-]/g, '');
    // if user already typed '-', keep first '-' and remove the rest
    const parts = cleaned.split('-').filter(Boolean);
    const joined = parts.join('');
    // insert '-' between letters prefix and number suffix (ABC1234 -> ABC-1234)
    const m = joined.match(/^([A-Z]+)([0-9].*)$/);
    if (m) return `${m[1]}-${m[2]}`.replace(/-+/g, '-');
    return cleaned.replace(/-+/g, '-');
  }, []);

  const pickVehicle = useCallback((v) => {
    if (!v) return;
    const formatted = formatVehicleNumber(v);
    setQuickVehicleNumber(formatted);
    const meta = loadVehicleMeta(formatted);
    if (meta?.typeId != null) setQuickVehicleTypeId(String(meta.typeId));
    if (meta?.currentKm != null) setQuickCurrentKm(String(meta.currentKm));
    setShowVehicleSuggestions(false);
    setVehicleSuggestionIndex(-1);
  }, [loadVehicleMeta, formatVehicleNumber]);

  const handleAddVehicleNow = useCallback(() => {
    const mobile = normalizeMobile10(quickCustomerPhone);
    const vehicle = formatVehicleNumber((quickVehicleNumber || '').toString().trim());
    if (!mobile || !vehicle) return;
    saveVehicleForMobile(mobile, vehicle);
    saveVehicleMeta(vehicle, {
      typeId: quickVehicleTypeId || null,
      currentKm: quickCurrentKm === '' ? null : Number(quickCurrentKm)
    });
    setQuickVehicleNumber('');
    setQuickCurrentKm('');
    // Refresh options immediately
    const map = getMobileVehicleMap();
    const list = Array.isArray(map[mobile]) ? map[mobile] : [];
    setQuickVehicleOptions(list);
  }, [quickCustomerPhone, quickVehicleNumber, quickVehicleTypeId, quickCurrentKm, normalizeMobile10, saveVehicleForMobile, saveVehicleMeta, getMobileVehicleMap, formatVehicleNumber]);

  // Auto-save non-inventory: when setting is on, save manual item as product in background
  const saveNonInventoryProductToSystem = useCallback(async (name, sellingPrice, barcode) => {
    if (!name || sellingPrice == null || isNaN(Number(sellingPrice))) return;
    const payload = {
      name: String(name).trim(),
      sellingPrice: Number(sellingPrice),
      quantity: 0
    };
    const b = barcode && String(barcode).trim();
    if (b && !b.startsWith('DUM-')) payload.barcode = b;
    try {
      await post('/products/create-with-barcode', payload);
    } catch (err) {
      console.warn('Auto-save non-inventory product failed:', err?.message || err);
    }
  }, []);
  const businessInfo = {
    name: settings.storeName,
    address: settings.storeAddress,
    phone: settings.storePhone
  };

  // Force no scrollbars on main content area while sales screen is visible
  useEffect(() => {
    const appContent = document.querySelector('.app-content');
    if (appContent) {
      const prev = { overflow: appContent.style.overflow, overflowX: appContent.style.overflowX, overflowY: appContent.style.overflowY };
      appContent.style.overflow = 'hidden';
      appContent.style.overflowX = 'hidden';
      appContent.style.overflowY = 'hidden';
      return () => {
        appContent.style.overflow = prev.overflow;
        appContent.style.overflowX = prev.overflowX;
        appContent.style.overflowY = prev.overflowY;
      };
    }
  }, []);

  // Items per page from cart table container height so no row is shown partially
  const CART_HEADER_HEIGHT = 52;
  const CART_ROW_HEIGHT = 88;
  useEffect(() => {
    const el = cartTableContainerRef.current;
    if (!el) return;
    const updateFromContainerHeight = () => {
      const containerHeight = el.clientHeight;
      if (containerHeight >= CART_HEADER_HEIGHT + CART_ROW_HEIGHT) {
        const availableForRows = containerHeight - CART_HEADER_HEIGHT - 12;
        const rowsThatFit = Math.floor(availableForRows / CART_ROW_HEIGHT);
        setItemsPerCartPage(Math.max(2, Math.min(rowsThatFit, 12)));
      } else {
        const fallback = window.innerHeight < 700 ? 3 : window.innerHeight < 900 ? 4 : 5;
        setItemsPerCartPage(Math.max(2, fallback));
      }
    };
    updateFromContainerHeight();
    const raf = requestAnimationFrame(updateFromContainerHeight);
    const ro = new ResizeObserver(updateFromContainerHeight);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // Sync UI discount input with underlying amount and mode
  useEffect(() => {
    if (discountMode === 'fixed') {
      setDiscountInput(Number(globalDiscount || 0));
    } else {
      const baseTotal = Number(total || 0);
      const pct = baseTotal > 0 ? ((Number(globalDiscount || 0) / baseTotal) * 100) : 0;
      setDiscountInput(Number.isFinite(pct) ? Number(pct.toFixed(2)) : 0);
    }
  }, [discountMode, globalDiscount, total]);

  // Load warehouses and set default
  useEffect(() => {
    const loadWarehouses = async () => {
      try {
        const res = await get('/warehouses');
        if (res.success && res.data?.length) {
          setWarehouses(res.data);
          const defaultId = DEFAULT_WAREHOUSE_ID || res.data[0]?.id;
          if (!selectedWarehouseId && defaultId) {
            setSelectedWarehouse(defaultId);
          }
        }
      } catch (err) {
        console.error('Failed to load warehouses:', err);
      }
    };
    loadWarehouses();
  }, []);

  // Sync payment methods from Product Management (Units & Payment Methods tab)
  useEffect(() => {
    const list = getPaymentMethods();
    setPaymentMethodsList(list);
    const codes = list.map(m => m.code);
    if (codes.length && !codes.includes(paymentMethod)) {
      setPaymentMethod(codes[0]);
    }
  }, []);

  // Sync sales types from Masters (localStorage)
  useEffect(() => {
    const sync = () => {
      const list = getSalesTypes();
      setSalesTypesList(list);
      const codes = list.map((m) => m.code);
      if (codes.length && !codes.includes(salesType)) {
        setSalesType(codes[0]);
      }
    };
    sync();
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [salesType]);

  const handleWarehouseChange = (newId) => {
    if (canChangeWarehouse) {
      setSelectedWarehouse(newId);
    } else {
      setPendingWarehouseChange(newId);
      setShowManagerAuthModal(true);
    }
  };

  const handleManagerAuthSuccess = () => {
    if (pendingWarehouseChange != null) {
      setSelectedWarehouse(pendingWarehouseChange);
      setPendingWarehouseChange(null);
    }
    setShowManagerAuthModal(false);
    setTimeout(() => warehouseSelectRef.current?.focus?.(), 100);
  };

  // Load product stock status
  useEffect(() => {
    const loadProductStockStatus = async () => {
      try {
        const response = await get('/products');
        const stockStatus = {};
        const products = response.data || [];
        products.forEach(product => {
          const inventory = product.inventory || {};
          const quantity = inventory.quantity || 0;
          const minStockLevel = product.minStockLevel || 0;

          if (quantity <= 0) {
            stockStatus[product.id] = 'out-of-stock';
          } else if (quantity <= minStockLevel) {
            stockStatus[product.id] = 'low-stock';
          } else {
            stockStatus[product.id] = 'in-stock';
          }
        });
        setProductStockStatus(stockStatus);
        setAllProducts(products);
      } catch (error) {
        console.error('Failed to load product stock status:', error);
      }
    };

    loadProductStockStatus();
  }, []);

  // Enhanced barcode scanning with timestamp tracking
  const handleBarcodeAutoSubmit = async (scannedBarcode) => {
    if (!scannedBarcode.trim()) return;

    const scanTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    try {
      setIsProcessing(true);
      // Record the scan time immediately
      setBarcodeScanTimestamps(prev => ({
        ...prev,
        [scannedBarcode]: scanTime
      }));

      const response = await get(`/products/barcode/${scannedBarcode}`);
      const product = response.data;

      if (product) {
        // Check if product is inactive
        if (!product.isActive) {
          alert(`⚠️ Cannot add "${product.name}" - Product is INACTIVE!\n(Scanned at: ${scanTime})`);
          return;
        }

        // Use suggested selling price (batch/GRN) when API returns it, so both product and batch prices work at sales time
        const baseUnitPrice = product.suggestedSellingPrice ?? product.sellingPrice ?? product.price;
        const productToAdd = {
          ...product,
          baseUnitPrice,
          saleUnitId: product.baseUnitId || null,
          unit: product.unit || 'pcs',
          price: baseUnitPrice
        };
        // Allow sale regardless of stock quantity (stock not considered for adding to cart)
        // Add to cart with timestamp (works on both Screen A and Screen B)
        enhancedAddProduct(productToAdd, quantity);

        // At scan time: when product has suggested (GRN) price, always show both suggested and product price
        const suggested = product.suggestedSellingPrice != null ? Number(product.suggestedSellingPrice) : null;
        const productPriceRaw = product.productSellingPrice ?? product.sellingPrice ?? product.price;
        const productPrice = productPriceRaw != null && productPriceRaw !== '' ? Number(productPriceRaw) : suggested;
        if (suggested != null) {
          setScanPriceSuggestionMessage({
            productName: product.name,
            suggestedPrice: suggested,
            productPrice: productPrice ?? suggested
          });
          setTimeout(() => setScanPriceSuggestionMessage(null), 5000);
        } else {
          setScanPriceSuggestionMessage(null);
        }

        setBarcode('');
        setQuantity(1);
        setPendingScannedBarcode(null); // clear so manual form is not prefilled with old "not found" barcode

        setTimeout(() => {
          if (mode === 'DUMMY') dummyBarcodeRef.current?.focus();
          else barcodeInputRef.current?.focus();
        }, 100);
      } else {
        // Product not found
        if (mode === 'DUMMY') {
          // Screen B: add as dummy; combined field keeps barcode as name, user enters price & qty
          setPendingScannedBarcode(scannedBarcode);
          setBarcode(scannedBarcode);
          setDummyPrice('');
          setDummyQty(1);
          setTimeout(() => dummyBarcodeRef.current?.focus(), 100);
        } else {
          const addToSystem = window.confirm(
            t('sales.barcodeNotFoundAddToSystem') || `Product not found for barcode "${scannedBarcode}". Add this product to the system? You can edit details and save.`
          );
          if (addToSystem) {
            sessionStorage.setItem('pendingBarcodeForQuickAdd', scannedBarcode);
            window.dispatchEvent(new Event('pos-open-quick-product-modal'));
          }
        }
      }
    } catch (error) {
      console.error('Error fetching product by barcode:', error);
      if (mode === 'DUMMY') {
        setPendingScannedBarcode(scannedBarcode);
        setBarcode(scannedBarcode);
        setDummyPrice('');
        setDummyQty(1);
        setTimeout(() => dummyBarcodeRef.current?.focus(), 100);
      } else {
        const addToSystem = window.confirm(
          t('sales.barcodeNotFoundAddToSystem') || `Product not found for barcode "${scannedBarcode}". Add this product to the system? You can edit details and save.`
        );
        if (addToSystem) {
          sessionStorage.setItem('pendingBarcodeForQuickAdd', scannedBarcode);
          window.dispatchEvent(new Event('pos-open-quick-product-modal'));
        }
      }
    }
    finally {
      setIsProcessing(false);
    }
  };

  // Enhanced addProduct to track timestamps
  const enhancedAddProduct = useCallback((product, quantity = 1) => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    // Check if product is inactive
    if (product.isActive === false) {
      alert(`⚠️ Cannot add "${product.name}" - Product is INACTIVE!`);
      return;
    }

    // Stock quantity is not considered - sales allowed without quantity in system
    // Add timestamp tracking
    setCartItemTimestamps(prev => ({
      ...prev,
      [product.id]: timestamp
    }));

    addProduct(product, quantity);
  }, [addProduct, productStockStatus]);
  useEffect(() => {
    // Check if there's a pending barcode from the global keyboard handler
    const pendingBarcode = sessionStorage.getItem('pendingBarcode');
    if (pendingBarcode) {
      // Process the pending barcode
      setBarcode(pendingBarcode);

      // Clear the pending barcode
      sessionStorage.removeItem('pendingBarcode');

      // Submit the barcode automatically
      handleBarcodeAutoSubmit(pendingBarcode);
    } else {
      // Just focus the barcode input if no pending barcode and no modal is open
      if (!document.querySelector('.modal-overlay')) {
        barcodeInputRef.current?.focus();
      }
    }

    // Listen for custom global barcode events
    const handleGlobalBarcode = (e) => {
      const scannedBarcode = e.detail?.barcode;
      if (scannedBarcode) {
        setBarcode(scannedBarcode);
        handleBarcodeAutoSubmit(scannedBarcode);
      }
    };

    window.addEventListener('pos-barcode-scan', handleGlobalBarcode);

    // ESC closure for History (only if it's the active modal)
    const handleHistoryEscape = (e) => {
      if (e.key === 'Escape' && isHistoryOpen) {
        setIsHistoryOpen(false);
      }
    };

    window.addEventListener('keydown', handleHistoryEscape);

    return () => {
      window.removeEventListener('pos-barcode-scan', handleGlobalBarcode);
      window.removeEventListener('keydown', handleHistoryEscape);
    };
  }, [isHistoryOpen]);

  // Direct Ctrl+R listener for toggling return mode
  const listenerAddedRef = useRef(false);

  useEffect(() => {
    if (listenerAddedRef.current) return; // Prevent duplicate listeners

    const handleToggleReturn = (e) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        e.stopPropagation();

        setIsReturnMode(currentValue => !currentValue);
      }
    };

    window.addEventListener('keydown', handleToggleReturn, { capture: true });
    listenerAddedRef.current = true;

    return () => {
      window.removeEventListener('keydown', handleToggleReturn, { capture: true });
      listenerAddedRef.current = false;
    };
  }, []); // Empty deps is OK since we use functional setState

  // Handle Screen Switching Shortcuts (Alt+A / Alt+B) and Alt+N - use event.code for Sinhala/English layouts
  useEffect(() => {
    const handleScreenSwitch = (e) => {
      if (!e.altKey || !e.code) return;
      if (e.code === 'KeyA') { e.preventDefault(); setMode('LIVE'); return; }
      if (e.code === 'KeyB') { e.preventDefault(); setMode('DUMMY'); return; }
      if (e.code === 'KeyN' && mode === 'DUMMY') { e.preventDefault(); setShowAddProductPopup(true); }
    };

    window.addEventListener('keydown', handleScreenSwitch);
    return () => window.removeEventListener('keydown', handleScreenSwitch);
  }, [setMode, mode]);

  // Fetch user details
  const fetchUserDetails = async (userId) => {
    try {
      const result = await get(`/users/${userId}`);
      if (result.success) {
        setCurrentUserDetails(result.data);
      }
    } catch (error) {
      console.error('Error fetching user details:', error);
    }
  };

  useEffect(() => {
    if (currentUserId) {
      fetchUserDetails(currentUserId);
    }
  }, [currentUserId]);

  // Fetch top selling products
  const fetchTopSellingProducts = async () => {
    try {
      const result = await get('/products/top-selling?limit=12');
      if (result.success && result.data) {
        setTopSellingProducts(result.data);
      } else {
        console.warn('No top selling products returned from API');
        setTopSellingProducts([]);
      }
    } catch (error) {
      console.error('Error fetching top selling products:', error);
      setTopSellingProducts([]);
    }
  };

  // Load top selling products on component mount
  useEffect(() => {
    fetchTopSellingProducts();
  }, []);

  // Load units + conversions once (for Screen B unit pricing)
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const [uRes, cRes] = await Promise.all([
          get('/units'),
          get('/units/conversions')
        ]);
        if (!mounted) return;
        if (uRes?.success && Array.isArray(uRes.data)) setUnits(uRes.data);
        if (cRes?.success && Array.isArray(cRes.data)) setUnitConversions(cRes.data);
      } catch (e) {
        // non-fatal
      }
    };
    load();
    return () => { mounted = false; };
  }, []);

  const getUnitIdByShortName = useCallback((shortName) => {
    if (!shortName) return null;
    const s = String(shortName).trim().toLowerCase();
    const u = units.find(x => String(x.shortName).trim().toLowerCase() === s);
    return u?.id ? Number(u.id) : null;
  }, [units]);

  const getConversionFactor = useCallback((fromUnitId, toUnitId) => {
    const from = Number(fromUnitId);
    const to = Number(toUnitId);
    if (!from || !to) return null;
    if (from === to) return 1;
    const direct = unitConversions.find(c => Number(c.fromUnitId) === from && Number(c.toUnitId) === to);
    if (direct) return Number(direct.conversionFactor);
    const reverse = unitConversions.find(c => Number(c.fromUnitId) === to && Number(c.toUnitId) === from);
    if (reverse) {
      const f = Number(reverse.conversionFactor);
      return f ? (1 / f) : null;
    }
    return null;
  }, [unitConversions]);

  // Screen B Redesign: Manual Dummy Entry State
  const [dummyQty, setDummyQty] = useState(1);
  const [dummyUnit, setDummyUnit] = useState('pcs');
  const [dummyPrice, setDummyPrice] = useState('');
  const [dummyDiscount, setDummyDiscount] = useState('');
  const [dummyDiscountMode, setDummyDiscountMode] = useState('fixed'); // 'fixed' | 'percentage'
  const [dummyDescription, setDummyDescription] = useState('');
  const [shakeField, setShakeField] = useState(null); // 'name', 'qty', 'price'

  const dummyQtyRef = useRef(null);
  const dummyPriceRef = useRef(null);
  const dummyDiscountRef = useRef(null);
  const dummyDescriptionRef = useRef(null);
  const dummyBarcodeRef = useRef(null);
  const warehouseSelectRef = useRef(null);
  const [pendingScannedBarcode, setPendingScannedBarcode] = useState(null); // Screen B: barcode not found → add as dummy with this barcode

  // Alt+N popup: add product (name, price, qty, discount F/P, barcode) to current transaction
  const [showAddProductPopup, setShowAddProductPopup] = useState(false);
  const [popupName, setPopupName] = useState('');
  const [popupPrice, setPopupPrice] = useState('');
  const [popupQty, setPopupQty] = useState(1);
  const [popupDiscount, setPopupDiscount] = useState('');
  const [popupDiscountMode, setPopupDiscountMode] = useState('fixed'); // 'fixed' | 'percentage'
  const [popupBarcode, setPopupBarcode] = useState('');
  const popupNameRef = useRef(null);

  // Default to Screen B (DUMMY) when Sales screen loads
  useEffect(() => {
    setMode('DUMMY');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- run once on mount to set default screen

  // Auto-focus on mode change
  useEffect(() => {
    setTimeout(() => {
      if (mode === 'DUMMY') {
        dummyBarcodeRef.current?.focus();
      } else {
        barcodeInputRef.current?.focus();
      }
    }, 100);
  }, [mode]);

  const handleDummySubmit = async (e) => {
    if (e) e.preventDefault();

    const itemName = barcode.trim();
    if (!itemName) {
      setShakeField('name');
      setTimeout(() => setShakeField(null), 400);
      dummyBarcodeRef.current?.focus();
      return;
    }

    const qty = parseFloat(dummyQty);
    if (isNaN(qty) || qty <= 0) {
      setShakeField('qty');
      setTimeout(() => setShakeField(null), 400);
      dummyQtyRef.current?.focus();
      return;
    }

    const basePrice = parseFloat(dummyPrice);
    if (isNaN(basePrice) || basePrice <= 0) {
      setShakeField('price');
      setTimeout(() => setShakeField(null), 400);
      dummyPriceRef.current?.focus();
      return;
    }

    // Price is stored per base unit (kg/l). If selling unit is a sub-unit (g/ml),
    // auto-convert to get per-sale-unit price.
    const saleUnitShort = (dummyUnit || 'pcs').toString().trim() || 'pcs';

    // Ensure we have units + conversions before attempting to convert.
    // Without this, user can submit before the initial load finishes and conversion will be skipped.
    let unitsLocal = units;
    let conversionsLocal = unitConversions;
    if (saleUnitShort.toLowerCase() !== 'pcs' && (unitsLocal.length === 0 || conversionsLocal.length === 0)) {
      try {
        const [uRes, cRes] = await Promise.all([
          get('/units'),
          get('/units/conversions')
        ]);
        if (uRes?.success && Array.isArray(uRes.data)) {
          unitsLocal = uRes.data;
          setUnits(uRes.data);
        }
        if (cRes?.success && Array.isArray(cRes.data)) {
          conversionsLocal = cRes.data;
          setUnitConversions(cRes.data);
        }
      } catch (_) {
        // ignore
      }
    }

    const saleUnitId = (() => {
      const s = saleUnitShort.toLowerCase();
      const u = unitsLocal.find(x => String(x.shortName).trim().toLowerCase() === s);
      return u?.id ? Number(u.id) : null;
    })();
    let baseUnitId = null;
    let effectiveUnitPrice = basePrice;
    if (saleUnitId) {
      // Convert base-unit price → sale-unit price using whichever direction exists:
      // - If DB has base→sale (kg→g = 1000): salePrice = basePrice / 1000
      // - If DB has sale→base (g→kg = 0.001): salePrice = basePrice * 0.001
      const toSale = conversionsLocal.find(
        (c) => Number(c.toUnitId) === Number(saleUnitId) && Number(c.conversionFactor) > 1
      );
      const toBase = conversionsLocal.find(
        (c) => Number(c.fromUnitId) === Number(saleUnitId) && Number(c.conversionFactor) > 0 && Number(c.conversionFactor) < 1
      );

      if (toSale) {
        baseUnitId = Number(toSale.fromUnitId);
        const f = Number(toSale.conversionFactor);
        if (Number.isFinite(f) && f > 0) {
          effectiveUnitPrice = Number((basePrice / f).toFixed(4));
        }
      } else if (toBase) {
        baseUnitId = Number(toBase.toUnitId);
        const f = Number(toBase.conversionFactor);
        if (Number.isFinite(f) && f > 0) {
          effectiveUnitPrice = Number((basePrice * f).toFixed(4));
        }
      }
    }

    const lineTotal = effectiveUnitPrice * qty;
    let discountAmount = 0;
    const discountVal = parseFloat(dummyDiscount);
    if (!isNaN(discountVal) && discountVal > 0) {
      if (dummyDiscountMode === 'percentage') {
        discountAmount = (lineTotal * discountVal) / 100;
      } else {
        discountAmount = Math.min(discountVal, lineTotal);
      }
    }
    discountAmount = Number((discountAmount).toFixed(2));

    const tempSku = `DUM-${Math.random().toString(36).substr(2, 5).toUpperCase()}`;
    const itemBarcode = pendingScannedBarcode || tempSku;
    const descTrim = dummyDescription.trim();
    const manualItem = {
      id: tempSku,
      productId: tempSku,
      name: itemName,
      price: effectiveUnitPrice,
      baseUnitPrice: basePrice,
      quantity: qty,
      unit: saleUnitShort,
      saleUnitId: saleUnitId || null,
      baseUnitId: baseUnitId || null,
      discount: dummyDiscountMode === 'percentage' ? discountAmount : Number((parseFloat(dummyDiscount) || 0).toFixed(4)),
      discountType: dummyDiscountMode,
      barcode: itemBarcode,
      isManualEntry: true,
      ...(descTrim && { description: descTrim })
    };

    addProduct(manualItem, qty);

    if (settings.autoSaveNonInventory) {
      // Save the base price (per base unit) when persisting as product
      saveNonInventoryProductToSystem(itemName, basePrice, itemBarcode);
    }

    setBarcode('');
    setDummyQty(1);
    setDummyPrice('');
    setDummyUnit('pcs');
    setDummyDiscount('');
    setDummyDescription('');
    setPendingScannedBarcode(null);
    dummyBarcodeRef.current?.focus();
  };

  // Focus popup name input when Alt+N popup opens
  useEffect(() => {
    if (showAddProductPopup) {
      setPopupName('');
      setPopupPrice('');
      setPopupQty(1);
      setPopupDiscount('');
      setPopupDiscountMode('fixed');
      setPopupBarcode('');
      setTimeout(() => popupNameRef.current?.focus(), 50);
    }
  }, [showAddProductPopup]);

  // F = fixed, P = percentage; Esc = close; F10 = Add and Close. Do NOT trigger F/P when focus is in any input.
  const addProductPopupSubmitRef = useRef(null);
  useEffect(() => {
    if (!showAddProductPopup || mode !== 'DUMMY') return;
    const isInputField = (target) => {
      if (!target || !target.tagName) return false;
      const tag = target.tagName.toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowAddProductPopup(false);
      } else if (e.key === 'F10') {
        e.preventDefault();
        e.stopPropagation();
        addProductPopupSubmitRef.current?.(e, true); // Add and Close
      } else if (e.key === 'f' || e.key === 'F') {
        if (isInputField(e.target)) return;
        e.preventDefault();
        setPopupDiscountMode('fixed');
      } else if (e.key === 'p' || e.key === 'P') {
        if (isInputField(e.target)) return;
        e.preventDefault();
        setPopupDiscountMode('percentage');
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [showAddProductPopup, mode]);

  // Reset Add Product popup form for next item (Add and Next)
  const resetAddProductPopupForm = useCallback(() => {
    setPopupName('');
    setPopupPrice('');
    setPopupQty(1);
    setPopupDiscount('');
    setPopupBarcode('');
    setPopupDiscountMode('fixed');
    setTimeout(() => popupNameRef.current?.focus(), 50);
  }, []);

  // Add product from Alt+N popup: closeAfter = false → Add and Next (keep popup open); true → Add and Close
  const handleAddProductPopupSubmit = (e, closeAfter = false) => {
    if (e) e.preventDefault();
    if (!popupName.trim()) {
      popupNameRef.current?.focus();
      return;
    }
    const qty = parseFloat(popupQty);
    if (isNaN(qty) || qty <= 0) {
      return;
    }
    const price = parseFloat(popupPrice);
    if (isNaN(price) || price <= 0) {
      return;
    }
    const lineTotal = price * qty;
    let discountAmount = 0;
    const discountVal = parseFloat(popupDiscount);
    if (!isNaN(discountVal) && discountVal > 0) {
      if (popupDiscountMode === 'percentage') {
        discountAmount = (lineTotal * discountVal) / 100;
      } else {
        discountAmount = Math.min(discountVal, lineTotal);
      }
    }
    const tempSku = `DUM-${Math.random().toString(36).substr(2, 5).toUpperCase()}`;
    const itemBarcode = (popupBarcode && String(popupBarcode).trim()) || tempSku;
    const manualItem = {
      id: tempSku,
      productId: tempSku,
      name: popupName.trim(),
      price: price,
      quantity: qty,
      discount: popupDiscountMode === 'percentage' ? Number((discountAmount).toFixed(2)) : Number((parseFloat(popupDiscount) || 0).toFixed(4)),
      discountType: popupDiscountMode,
      barcode: itemBarcode,
      isManualEntry: true
    };
    addProduct(manualItem, qty);

    if (settings.autoSaveNonInventory) {
      saveNonInventoryProductToSystem(popupName.trim(), price, itemBarcode);
    }

    if (closeAfter) {
      setShowAddProductPopup(false);
    } else {
      resetAddProductPopupForm();
    }
  };
  addProductPopupSubmitRef.current = handleAddProductPopupSubmit;

  // Handle barcode scanning
  const handleBarcodeChange = (e) => {
    const value = e.target.value;
    setBarcode(value);
  };

  const handleBarcodeKeyDown = (e) => {
    if (e.key === 'Enter' && barcode.trim() && !isProcessing) {
      handleBarcodeAutoSubmit(barcode.trim());
      e.preventDefault(); // Prevent any other Enter key handlers from triggering
    }
    // Also support global History close here
    if (e.key === 'Escape' && isHistoryOpen) {
      setIsHistoryOpen(false);
    }
  };

  const handleAddProductFromSearch = (product) => {
    // Check if product is inactive
    if (product.isActive === false) {
      alert(`⚠️ Cannot add "${product.name}" - Product is INACTIVE!`);
      return;
    }

    const baseUnitPrice = product.suggestedSellingPrice ?? product.sellingPrice ?? product.price;
    const productToAdd = {
      ...product,
      baseUnitPrice,
      saleUnitId: product.baseUnitId || null,
      unit: product.unit || 'pcs',
      price: baseUnitPrice,
    };
    addProduct(productToAdd, quantity);
  };

  const handleAddQuickProduct = (product) => {
    // Check if product is inactive
    if (product.isActive === false) {
      alert(`⚠️ Cannot add "${product.name}" - Product is INACTIVE!`);
      return;
    }

    const baseUnitPrice = product.suggestedSellingPrice ?? product.sellingPrice ?? product.price;
    const productToAdd = {
      ...product,
      baseUnitPrice,
      saleUnitId: product.baseUnitId || null,
      unit: product.unit || 'pcs',
      price: baseUnitPrice,
    };
    addProduct(productToAdd, quantity);
  };

  // Add product directly from top selling list
  const handleAddTopSellingProduct = useCallback((product) => {
    // Check if product is inactive
    if (product.isActive === false) {
      alert(`⚠️ Cannot add "${product.name}" - Product is INACTIVE!`);
      return;
    }

    const baseUnitPrice = product.suggestedSellingPrice ?? product.sellingPrice;
    const productToAdd = {
      ...product,
      baseUnitPrice,
      saleUnitId: product.baseUnitId || null,
      unit: product.unit || 'pcs',
      price: baseUnitPrice,
    };
    addProduct(productToAdd, quantity);
    // Move to last page when item is added
    const newTotalPages = Math.ceil((cart.length + 1) / itemsPerCartPage);
    setCartPage(newTotalPages);

    // Focus back to barcode input after adding
    setTimeout(() => {
      if (!document.querySelector('.modal-overlay')) {
        barcodeInputRef.current?.focus();
      }
    }, 100);
  }, [addProduct, quantity, cart.length, itemsPerCartPage]);

  const handleCompleteSale = async () => {
    if (cart.length === 0) {
      alert('Cannot complete sale: Cart is empty');
      return;
    }
    // If payment method selector is open, close it so we don't have two modals
    if (isPaymentMethodOpen) setIsPaymentMethodOpen(false);

    // If in return mode, show reason modal first
    if (isReturnMode) {
      setShowReturnReasonModal(true);
      return;
    }

    // Show payment modal to capture customer payment
    setShowPaymentModal(true);
  };

  const handlePaymentConfirm = async (payment) => {
    const mergedPayment = {
      ...payment,
      customerName: (quickCustomerName || '').trim() || null,
      customerPhone: normalizeMobile10(quickCustomerPhone),
    };

    const vehicle = (quickVehicleNumber || '').toString().trim();
    const phoneKey = normalizeMobile10(mergedPayment.customerPhone);
    const map = getMobileVehicleMap();
    const savedVehicles = phoneKey && Array.isArray(map[phoneKey]) ? map[phoneKey] : [];
    const allVehicles = Array.from(new Set([vehicle, ...savedVehicles].map(v => (v || '').toString().trim()).filter(Boolean)));
    const primaryVehicle = allVehicles.length > 0 ? (vehicle || allVehicles[0]) : '';
    const vehicleNotes = allVehicles.length > 0
      ? `Vehicle: ${primaryVehicle}${allVehicles.length > 1 ? ` | Vehicles: ${allVehicles.join(', ')}` : ''}`
      : '';

    const nextServiceParts = [];
    if (payment?.nextServiceDate) nextServiceParts.push(`Next service date: ${payment.nextServiceDate}`);
    if (payment?.nextServiceKm != null && payment.nextServiceKm !== '' && !Number.isNaN(Number(payment.nextServiceKm))) {
      nextServiceParts.push(`Next service KM: ${Number(payment.nextServiceKm)}`);
    }
    const nextServiceNotes = nextServiceParts.join(' | ');

    const notesCombined = [vehicleNotes, nextServiceNotes].filter(Boolean).join(' | ');
    mergedPayment.customerNotes = notesCombined || null;

    setPaymentData(mergedPayment);
    setShowPaymentModal(false);

    // Optimistic UI: build receipt from current cart + payment and show/print immediately
    const optimisticReceipt = {
      items: cart.map(item => ({
        productId: item.id,
        quantity: Number(item.quantity || 1),
        unitPrice: Number(item.price || 0),
        totalPrice: Number((Number(item.quantity || 1) * Number(item.price || 0)).toFixed(2)),
        discountAmount: Number(getLineDiscount ? getLineDiscount(item) : (item.discount || 0)),
        name: item.name,
        product: { name: item.name }
      })),
      discountAmount: Number(discount || 0),
      subtotal: Number(total || 0),
      netTotal: Number(netTotal || 0),
      taxAmount: 0,
      paymentMethod,
      type: isReturnMode ? 'return' : (((salesType || '').toString().toLowerCase() === 'quotations') ? 'quotation' : 'sale'),
      tenderedAmount: payment.tenderedAmount,
      change: payment.change,
      createdAt: new Date().toISOString(),
      transactionId: `TEMP-${Date.now()}`,
      user: { username: currentUser?.username || 'Cashier' },
      mode,
      customerName: mergedPayment.customerName || null,
      customerPhone: mergedPayment.customerPhone || null,
      customerNotes: mergedPayment.customerNotes || null
    };
    setReceiptData(optimisticReceipt);
    setShowReceipt(true);

    // Do not auto-print here; it can delay opening the receipt viewer.
    // User can press Enter or click Print inside the receipt modal.

    try {
      const saleResult = await completeSale(paymentMethod, {
        type: isReturnMode ? 'return' : (((salesType || '').toString().toLowerCase() === 'quotations') ? 'quotation' : 'sale'),
        tenderedAmount: mergedPayment.tenderedAmount,
        change: mergedPayment.change,
        customerName: mergedPayment.customerName || null,
        customerPhone: mergedPayment.customerPhone || null,
        customerNotes: mergedPayment.customerNotes || null
      });
      if (saleResult) {
        setReceiptData(saleResult);
        // New transaction: clear customer fields after successful completion
        setQuickCustomerPhone('');
        setQuickCustomerName('');
        setQuickVehicleNumber('');
        setQuickVehicleOptions([]);
        setShowPhoneSuggestions(false);
        setPhoneSuggestions([]);
        setPhoneSuggestionIndex(-1);
        setShowVehicleSuggestions(false);
        setVehicleSuggestionIndex(-1);
      }
      // Save/update customer in Settings > Customers
      const nameToSave = (mergedPayment.customerName || '').trim();
      const phone = (mergedPayment.customerPhone || '').trim() || null;
      if (nameToSave || phone) {
        try {
          const phoneKey = normalizeMobile10(phone);
          const map = getMobileVehicleMap();
          const savedVehicles = phoneKey && Array.isArray(map[phoneKey]) ? map[phoneKey] : [];
          const currentVehicle = (quickVehicleNumber || '').toString().trim();
          const allVehicles = Array.from(new Set([currentVehicle, ...savedVehicles].map(v => (v || '').toString().trim()).filter(Boolean)));
          const vehicleNumbers = allVehicles.length > 0 ? allVehicles.join(', ') : null;

          // Prefer update by phone (exact match) so we update the correct customer
          let existingByPhone = null;
          if (phoneKey) {
            const byPhoneRes = await get(`/customers/by-phone?phone=${encodeURIComponent(phoneKey)}`);
            if (byPhoneRes?.success) existingByPhone = byPhoneRes.data;
          }

          if (existingByPhone?.id) {
            await put(`/customers/${existingByPhone.id}`, {
              ...(nameToSave ? { name: nameToSave } : {}),
              ...(phoneKey ? { phone: phoneKey } : {}),
              ...(vehicleNumbers ? { vehicleNumbers } : {})
            });
          } else if (nameToSave) {
            // Fallback: match by name for older data without phone
            const custRes = await get('/customers');
            const rows = (custRes?.success && Array.isArray(custRes.data)) ? custRes.data : [];
            const matchByName = rows.find(c => String(c.name || '').trim().toLowerCase() === nameToSave.toLowerCase());
            if (!matchByName) {
              await post('/customers', { name: nameToSave, phone: phoneKey || null, vehicleNumbers });
            } else {
              await put(`/customers/${matchByName.id}`, {
                ...(phoneKey ? { phone: phoneKey } : {}),
                ...(vehicleNumbers ? { vehicleNumbers } : {})
              });
            }
          }
        } catch (e) {
          console.warn('Could not save customer to Settings:', e);
        }
      }

      // Remember vehicle numbers per mobile
      if ((mergedPayment.customerPhone || '').toString().trim() && vehicle) {
        saveVehicleForMobile(mergedPayment.customerPhone, vehicle);
      }
      setTimeout(() => {
        if (!document.querySelector('.modal-overlay')) {
          barcodeInputRef.current?.focus();
        }
        setBarcode('');
      }, 100);
    } catch (error) {
      console.error('Error completing sale:', error);
      alert('Error completing sale');
      // Receipt already shown; user can close or retry
    }
  };

  const handleRowClick = (index) => {
    setFocusedRow(index);
    // Ensure barcode input is cleared when focusing a row to prevent Enter key conflicts
    if (barcode) {
      setBarcode('');
    }
  };

  const handleUpdateCartItem = (updatedItem) => {
    const original = selectedRowIndex != null ? cart[selectedRowIndex] : null;
    const linePrice = original?.price;
    const patch = {
      ...(updatedItem.unit !== undefined ? { unit: updatedItem.unit } : {}),
      ...(updatedItem.saleUnitId !== undefined ? { saleUnitId: updatedItem.saleUnitId } : {}),
      ...(updatedItem.baseUnitId !== undefined ? { baseUnitId: updatedItem.baseUnitId } : {}),
      ...(updatedItem.baseUnitPrice !== undefined ? { baseUnitPrice: updatedItem.baseUnitPrice } : {}),
    };
    updateItemQuantity(updatedItem.id, updatedItem.quantity, linePrice);
    updateItemPrice(updatedItem.id, updatedItem.price, linePrice, patch);
    // Use updatedItem.price so we match the line after price was updated (reducer matches by id+price)
    updateItemDiscount(updatedItem.id, updatedItem.discount, updatedItem.price);
    setIsEditRowModalOpen(false);
    setSelectedRowIndex(null);
    setTimeout(() => {
      if (!document.querySelector('.modal-overlay')) {
        barcodeInputRef.current?.focus();
      }
    }, 100);
  };

  const handleReceiptPrintComplete = () => {
    setIsReceiptPrinting(false);
    setShowReceipt(false);
    setReceiptData(null);
    setTimeout(() => {
      if (!document.querySelector('.modal-overlay')) {
        barcodeInputRef.current?.focus();
      }
      setBarcode('');
    }, 100);
  };

  useEffect(() => {
    if (showReceipt && receiptModalRef.current) {
      receiptModalRef.current.focus();
    }
  }, [showReceipt]);

  const handleEditSale = (sale) => {
    if (cart.length > 0 && !window.confirm('Editing this sale will clear the current cart. Continue?')) {
      return;
    }

    clearCart(); // Assuming context provides clearCart

    // items in sale are usually from API; LIVE has .items, DUMMY has .payload.items
    const items = sale.items || sale.originalData?.items || sale.originalData?.payload?.items || sale.payload?.items || [];
    items.forEach(item => {
      const discount = Number(item.discountAmount ?? item.discount ?? 0) || 0;
      const product = {
        id: item.productId ?? item.id,
        name: item.product?.name || item.name || 'Unnamed',
        price: item.unitPrice ?? item.price ?? 0,
        barcode: item.product?.barcode || item.barcode || '',
        discount
      };
      addProduct(product, item.quantity ?? 1);
    });

    setIsHistoryOpen(false);
    alert(`Loaded Sale ${sale.transactionId} for editing.`);
  };







  // Function to search for products for scan/name autocomplete (barcode or product name)
  const searchScanProducts = async (query) => {
    if (query.length < 2) {
      setScanAutocompleteProducts([]);
      setShowScanAutocomplete(false);
      return;
    }

    try {
      setScanLoading(true);
      const response = await fetch(`/api/products?search=${encodeURIComponent(query)}&active=true&limit=10`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          // Allow products already in cart so user can add same product at the other price (row-level filter below)
          const filteredProducts = result.data;
          // When product has two different prices (GRN vs product), show two selectable rows so user can sell at either price
          const expanded = [];
          for (const p of filteredProducts) {
            const sug = p.suggestedSellingPrice != null ? Number(p.suggestedSellingPrice) : null;
            const prodPrice = p.productSellingPrice ?? p.sellingPrice ?? p.price;
            const prodNum = prodPrice != null && prodPrice !== '' ? Number(prodPrice) : null;
            if (sug != null && prodNum != null && sug !== prodNum) {
              expanded.push({ ...p, price: sug, priceOptionLabel: t('sales.suggestedPriceFromBatch'), _rowKey: `${p.id}-suggested` });
              expanded.push({ ...p, price: prodNum, priceOptionLabel: t('sales.productPrice'), _rowKey: `${p.id}-product` });
            } else {
              const singlePrice = p.suggestedSellingPrice ?? p.sellingPrice ?? p.price;
              expanded.push({ ...p, price: singlePrice, _rowKey: String(p.id) });
            }
          }
          // Hide only the exact (product, price) line that is already in cart so user can still add the other price
          const visible = expanded.filter(row => !cart.some(cartItem => cartItem.id === row.id && Number(cartItem.price) === Number(row.price)));
          setScanAutocompleteProducts(visible);
          setShowScanAutocomplete(visible.length > 0);
        }
      }
    } catch (error) {
      console.error('Error searching products:', error);
      setScanAutocompleteProducts([]);
      setShowScanAutocomplete(false);
    }
    finally {
      setScanLoading(false);
    }
  };

  // Function to add product from scan autocomplete (Screen A or Screen B); uses row's price when expanded (two-price rows)
  const handleAddScanProduct = (product) => {
    const baseUnitPrice = product.price ?? product.suggestedSellingPrice ?? product.sellingPrice ?? product.price;
    const productToAdd = {
      ...product,
      baseUnitPrice,
      saleUnitId: product.baseUnitId || null,
      unit: product.unit || 'pcs',
      price: baseUnitPrice
    };
    addProduct(productToAdd, 1);

    // Clear autocomplete
    setScanAutocompleteQuery('');
    setScanAutocompleteProducts([]);
    setShowScanAutocomplete(false);
    setBarcode('');

    // Focus back to scan input (Screen B or Screen A)
    setTimeout(() => {
      if (mode === 'DUMMY') dummyBarcodeRef.current?.focus();
      else barcodeInputRef.current?.focus();
    }, 100);
  };





  // Keyboard navigation for scan autocomplete
  const [selectedScanIndex, setSelectedScanIndex] = useState(-1);

  useEffect(() => {
    if (!showScanAutocomplete) {
      setSelectedScanIndex(-1);
      return;
    }

    const handleKeyDown = (e) => {
      // Only handle keys when scan autocomplete dropdown is visible
      if (!showScanAutocomplete) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedScanIndex(prev =>
          prev < scanAutocompleteProducts.length - 1 ? prev + 1 : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedScanIndex(prev =>
          prev > 0 ? prev - 1 : scanAutocompleteProducts.length - 1
        );
      } else if (e.key === 'Enter' && selectedScanIndex >= 0) {
        e.preventDefault();
        handleAddScanProduct(scanAutocompleteProducts[selectedScanIndex]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        // Close autocomplete dropdown
        setShowScanAutocomplete(false);
        setScanAutocompleteQuery('');
        setSelectedScanIndex(-1);
        if (mode === 'DUMMY') dummyBarcodeRef.current?.focus();
        else barcodeInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [showScanAutocomplete, scanAutocompleteProducts, selectedScanIndex, mode]);

  const handleDeleteRow = () => {
    if (focusedRow >= 0 && focusedRow < cart.length) {
      const item = cart[focusedRow];
      if (item) {
        removeItem(item.id, item.price);
        // Adjust focused row if it was the last item
        if (focusedRow >= cart.length - 1) {
          setFocusedRow(Math.max(0, cart.length - 2));
        }
      }
    }
  };

  // Initialize keyboard shortcuts
  useEffect(() => {
    const keyboardHandler = getPOSKeyboardHandler();

    // Clear existing shortcuts to avoid duplicates
    keyboardHandler.unregisterKey('F10');
    keyboardHandler.unregisterKey('Escape');
    keyboardHandler.unregisterKey('ArrowUp');
    keyboardHandler.unregisterKey('ArrowDown');
    keyboardHandler.unregisterKey('Enter');
    keyboardHandler.unregisterKey('Delete');
    keyboardHandler.unregisterKey('+');
    keyboardHandler.unregisterKey('-');
    keyboardHandler.unregisterKey('s');
    keyboardHandler.unregisterKey('p');
    keyboardHandler.unregisterKey('c');
    keyboardHandler.unregisterKey('d');
    keyboardHandler.unregisterKey('k');
    keyboardHandler.unregisterKey('g');

    // Ensure F10 is properly registered with high priority (skip when any modal/overlay open, e.g. search popup)
    keyboardHandler.registerKey('F10', handleCompleteSale, {
      description: 'Complete sale and print receipt',
      preventDefault: true,
      condition: () => !isAnyPOSModalOpen()
    });

    // Register POS-specific shortcuts with actual component functions
    registerPOSShortcuts({
      editRow: () => {
        if (showPaymentModal) return;
        if (showSuggestions) return;
        if (barcode) return;
        if (focusedRow >= 0 && focusedRow < cart.length) {
          setSelectedRowIndex(focusedRow);
          setIsEditRowModalOpen(true);
        }
      },
      clearTransaction: () => {
        // Clear cart and reset focus (also blocked by keyboard condition when search overlay open)
        if (isAnyPOSModalOpen()) return;
        if (cart.length === 0) return;
        if (window.confirm('Are you sure you want to clear the cart?')) {
          clearCart();
          setFocusedRow(-1);
          setSelectedRowIndex(null);
          setTimeout(() => barcodeInputRef.current?.focus(), 50);
        }
      },
      navigateUp: () => {
        // Completely disabled when suggestions modal is open
        if (showSuggestions) return;
        if (cart.length > 0) {
          setFocusedRow(prev => {
            const next = Math.max(0, prev - 1);
            // If the next focused row is on a different page, switch page
            const targetPage = Math.floor(next / itemsPerCartPage) + 1;
            if (targetPage !== cartPage) setCartPage(targetPage);
            return next;
          });
        }
      },
      navigateDown: () => {
        // Completely disabled when suggestions modal is open
        if (showSuggestions) return;
        if (cart.length > 0) {
          setFocusedRow(prev => {
            const next = Math.min(cart.length - 1, prev + 1);
            // If the next focused row is on a different page, switch page
            const targetPage = Math.floor(next / itemsPerCartPage) + 1;
            if (targetPage !== cartPage) setCartPage(targetPage);
            return next;
          });
        }
      },
      confirmSelection: () => {
        if (showPaymentModal) return;
        if (focusedRow >= 0 && focusedRow < cart.length && !barcode) {
          setSelectedRowIndex(focusedRow);
          setIsEditRowModalOpen(true);
        } else if (!barcode) {
          // If no focused row but Enter was pressed, just focus back to barcode input
          setTimeout(() => {
            if (!isAnyPOSModalOpen()) {
              barcodeInputRef.current?.focus();
            }
          }, 50);
        }
      },
      deleteRow: handleDeleteRow,
      increaseQuantity: () => {
        if (focusedRow >= 0 && focusedRow < cart.length) {
          const currentItem = cart[focusedRow];
          if (currentItem) {
            updateItemQuantity(currentItem.id, currentItem.quantity + 1, currentItem.price);
          }
        }
      },
      decreaseQuantity: () => {
        if (focusedRow >= 0 && focusedRow < cart.length) {
          const currentItem = cart[focusedRow];
          if (currentItem && currentItem.quantity > 1) {
            updateItemQuantity(currentItem.id, currentItem.quantity - 1, currentItem.price);
          }
        }
      },
      focusScanner: () => {
        // When transaction history is open, do not enable scan/sales shortcuts
        if (isHistoryOpen) return;
        const isModalOpen = isAnyPOSModalOpen() || isEditRowModalOpen || showReceipt;
        if (!isModalOpen) {
          if (mode === 'DUMMY') dummyBarcodeRef.current?.focus();
          else barcodeInputRef.current?.focus();
        }
      },
      focusProductName: () => {
        if (isHistoryOpen) return;
        if (!isAnyPOSModalOpen() && mode === 'DUMMY') dummyBarcodeRef.current?.focus();
      },
      focusDiscount: () => {
        if (isHistoryOpen) return;
        if (!isAnyPOSModalOpen() && mode === 'DUMMY') dummyDiscountRef.current?.focus();
      },
      // Add payment method shortcuts
      cyclePaymentMethod: () => {
        const list = getPaymentMethods();
        const codes = list.map(m => m.code);
        const currentIndex = codes.indexOf(paymentMethod);
        const nextIndex = codes.length ? (currentIndex + 1) % codes.length : 0;
        setPaymentMethod(codes[nextIndex] || 'cash');
      },
      setCashPayment: () => {
        const list = getPaymentMethods();
        const cash = list.find(m => m.code === 'cash');
        setPaymentMethod(cash ? cash.code : (list[0]?.code || 'cash'));
      },
      setCardPayment: () => {
        const list = getPaymentMethods();
        const card = list.find(m => m.code === 'card');
        setPaymentMethod(card ? card.code : (list[0]?.code || 'cash'));
      },
      setDigitalPayment: () => {
        const list = getPaymentMethods();
        const digital = list.find(m => m.code === 'digital');
        setPaymentMethod(digital ? digital.code : (list[0]?.code || 'cash'));
      },
      openHistory: () => {
        setIsHistoryOpen(prev => !prev);
      },
      openPaymentMethod: () => {
        if (isAnyPOSModalOpen()) return;
        setIsPaymentMethodOpen(true);
      },
      // Focus Transaction Discount (Alt+T)
      focusTransactionDiscount: () => {
        if (isAnyPOSModalOpen()) return;
        const el = overallDiscountRef.current || document.getElementById('overall-discount');
        if (el) {
          el.focus();
          el.select?.();
        }
      },
      focusWarehouse: () => {
        if (isAnyPOSModalOpen() || showManagerAuthModal || warehouses.length === 0) return;
        setIsWarehouseModalOpen(true);
      },
      focusSalesType: () => {
        if (isAnyPOSModalOpen()) return;
        const el = salesTypeSelectRef.current || document.getElementById('sales-type-select');
        if (el) el.focus();
      },
      addQuickProduct: () => {
        if (!isAnyPOSModalOpen()) {
          window.dispatchEvent(new Event('pos-open-quick-product-modal'));
        }
      }
    });

    // F1: Help/Demo - REMOVED as requested

    // Clear only the F1-F12 handlers that were used for top selling products originally
    for (let i = 1; i <= 12; i++) {
      if (i !== 2 && i !== 4 && i !== 8 && i !== 10) {
        keyboardHandler.unregisterKey(`F${i}`);
      }
    }

    // Register F1 for Help Demo (language enabled)
    keyboardHandler.registerKey('F1', () => {
      if (isAnyPOSModalOpen()) return;
      setIsHelpDemoOpen(true);
    }, { preventDefault: true, description: 'Open Help / Demo' });

    return () => {
      // Unregister shortcuts when leaving Sales screen
      keyboardHandler.unregisterKey('F10');
      keyboardHandler.unregisterKey('F1');
      keyboardHandler.unregisterKey('Escape');
      keyboardHandler.unregisterKey('ArrowUp');
      keyboardHandler.unregisterKey('ArrowDown');
      keyboardHandler.unregisterKey('Enter');
      keyboardHandler.unregisterKey('Delete');
      keyboardHandler.unregisterKey('+');
      keyboardHandler.unregisterKey('-');
      keyboardHandler.unregisterKey('s');
      keyboardHandler.unregisterKey('p');
      keyboardHandler.unregisterKey('c');
      keyboardHandler.unregisterKey('d');
      keyboardHandler.unregisterKey('k');
      keyboardHandler.unregisterKey('g');
      keyboardHandler.unregisterKey('a');
      keyboardHandler.unregisterKey('h');
      keyboardHandler.unregisterKey('n');
      keyboardHandler.unregisterKey('i');

      for (let i = 1; i <= 12; i++) {
        if (i !== 2 && i !== 8) {
          keyboardHandler.unregisterKey(`F${i}`);
        }
      }
    };
  }, [cart, focusedRow, handleCompleteSale, paymentMethod, updateItemQuantity, cartPage, isEditRowModalOpen, showReceipt, showSuggestions, showPaymentModal, warehouses.length]);

  // Separate effect for top selling products shortcuts with Ctrl+Letter
  useEffect(() => {
    if (!topSellingProducts || topSellingProducts.length === 0) return;

    const keyboardHandler = getPOSKeyboardHandler();

    // Clear existing Ctrl+Letter handlers
    // Avoid conflicts: Ctrl+S (save), Ctrl+P (print), Ctrl+A (select all), 
    // Ctrl+C (copy), Ctrl+V (paste), Ctrl+X (cut), Ctrl+Z (undo), 
    // Ctrl+F (find), Ctrl+R (return mode), Ctrl+W (close), Ctrl+N (new)
    // Safe letters: B, D, E, G, H, I, J, K, L, M, N, O, Q, T, U, W, X, Y, Z
    const safeLetters = ['B', 'D', 'E', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'Q', 'T', 'U', 'W', 'X', 'Y', 'Z'];

    // Clear all previous Ctrl+Letter handlers
    safeLetters.forEach(letter => {
      keyboardHandler.unregisterCtrlKey(letter);
    });

    // Register Ctrl+Letter handlers for top selling products
    const productsToRegister = topSellingProducts.slice(0, Math.min(12, safeLetters.length));
    productsToRegister.forEach((product, index) => {
      const letter = safeLetters[index];

      keyboardHandler.registerCtrlKey(letter, () => {
        console.log(`Ctrl+${letter} pressed - Adding product:`, product.name);
        enhancedAddProduct(product);
      }, {
        description: `Add ${product.name}`,
        condition: (event) => {
          // When sales transaction history is open, do not enable scan/sales shortcuts
          if (isHistoryOpen) return false;
          const tagName = event.target.tagName;
          const isInput = tagName === 'INPUT' || tagName === 'TEXTAREA';
          const isContentEditable = event.target.isContentEditable;
          const isModalOpen = document.querySelector('.modal-overlay');

          // Check if the focused input is the barcode scanner input (Screen A or Screen B)
          const isBarcodeInput =
            (barcodeInputRef.current && (event.target === barcodeInputRef.current || document.activeElement === barcodeInputRef.current)) ||
            (mode === 'DUMMY' && dummyBarcodeRef.current && (event.target === dummyBarcodeRef.current || document.activeElement === dummyBarcodeRef.current));

          // Allow shortcut if:
          // 1. Not in any input/textarea (normal case), OR
          // 2. In the barcode scanner input (user wants shortcuts to work here)
          // But still block if:
          // - In contentEditable elements
          // - Modal is open
          // - In other input fields (not barcode scanner)

          if (isModalOpen) {
            return false; // Always block when modal is open
          }

          if (isContentEditable) {
            return false; // Block in contentEditable
          }

          // Allow if not in any input, or if in barcode scanner input
          if (!isInput || isBarcodeInput) {
            return true;
          }

          // Block in other input fields
          return false;
        },
        preventDefault: true
      });
    });


    return () => {
      // Unregister top selling product shortcuts when leaving Sales screen
      safeLetters.forEach(letter => {
        keyboardHandler.unregisterCtrlKey(letter);
      });
    };
  }, [topSellingProducts, handleAddTopSellingProduct, isHistoryOpen, mode]);

  // Return Reason modal: F10 = Process Return, Esc = Cancel (capture phase, stop so POS handler doesn't run)
  useEffect(() => {
    if (!showReturnReasonModal) return;
    const handleReturnModalKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (returnSubmitLoading) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setShowReturnReasonModal(false);
        setReturnReason('');
      } else if (e.key === 'F10' || e.key === 'f10') {
        if (returnReason.trim() && !returnSubmitLoading) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          document.getElementById('return-submit-btn')?.click();
        }
      }
    };
    window.addEventListener('keydown', handleReturnModalKey, true);
    return () => window.removeEventListener('keydown', handleReturnModalKey, true);
  }, [showReturnReasonModal, returnReason, returnSubmitLoading]);

  // When page is full and user adds an item: switch to the page that shows the new item (last page). When items are removed: keep current page valid.
  const prevCartLengthRef = useRef(cart.length);
  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(cart.length / itemsPerCartPage));
    if (cart.length > prevCartLengthRef.current) {
      setCartPage(totalPages);
    } else if (cart.length < prevCartLengthRef.current) {
      setCartPage((p) => Math.min(p, totalPages));
    }
    prevCartLengthRef.current = cart.length;
  }, [cart.length, itemsPerCartPage]);

  // When itemsPerCartPage changes (e.g. resize), clamp current page to valid range
  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(cart.length / itemsPerCartPage));
    setCartPage((p) => Math.min(p, totalPages));
  }, [itemsPerCartPage]);

  // Pagination calculations for cart
  const cartTotalPages = Math.ceil(cart.length / itemsPerCartPage);
  const currentCartItems = cart.slice((cartPage - 1) * itemsPerCartPage, cartPage * itemsPerCartPage);

  return (
    <div className="pos-container" style={{ overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden' }}>
      <div className="pos-content" style={{ overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden' }}>
        {/* Return Mode Banner */}
        {isReturnMode && (
          <div className="return-mode-banner">
            🔄 RETURN MODE ACTIVE - Click Ctrl+R to Exit
          </div>
        )}
        <div className="sales-screen-container" style={{ overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden' }}>
          {/* Left Panel - Control Center */}
          <div className={`sales-left-panel ${mode === 'DUMMY' ? 'glass-panel sales-left-panel--screen-b' : ''}`} style={{ borderRadius: '16px', overflow: 'hidden' }}>
            <div className={mode === 'DUMMY' ? 'sales-scan-manual-area sales-scan-manual-area--screen-b' : 'sales-scan-manual-area'} style={{ marginBottom: 10, position: 'relative' }}>
              {/* Customer quick details (transaction keyed by mobile) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                    {t('customers.phone') || 'Mobile number'}
                  </div>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="tel"
                      value={quickCustomerPhone}
                      onChange={(e) => {
                        setQuickCustomerPhone(normalizeMobile10(e.target.value));
                        setShowPhoneSuggestions(true);
                        setPhoneSuggestionIndex(-1);
                      }}
                      onFocus={() => {
                        setPhoneInputFocused(true);
                        if (phoneSuggestions.length > 0) setShowPhoneSuggestions(true);
                      }}
                      onBlur={() => {
                        setPhoneInputFocused(false);
                        setTimeout(() => {
                          setShowPhoneSuggestions(false);
                          setPhoneSuggestionIndex(-1);
                        }, 150);
                      }}
                      onKeyDown={(e) => {
                        if (!showPhoneSuggestions || phoneSuggestions.length === 0) return;
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setPhoneSuggestionIndex((i) => Math.min(i + 1, phoneSuggestions.length - 1));
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setPhoneSuggestionIndex((i) => Math.max(i - 1, 0));
                        } else if (e.key === 'Enter') {
                          if (phoneSuggestionIndex >= 0 && phoneSuggestions[phoneSuggestionIndex]) {
                            e.preventDefault();
                            pickPhoneSuggestion(phoneSuggestions[phoneSuggestionIndex]);
                          }
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setShowPhoneSuggestions(false);
                          setPhoneSuggestionIndex(-1);
                        }
                      }}
                      placeholder="0755555585"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      className="sales-barcode-scan-field"
                      style={{ paddingTop: 8, paddingBottom: 8 }}
                    />

                    {showPhoneSuggestions && phoneSuggestions.length > 0 && (
                      <div
                        ref={phoneSuggestionsRef}
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          right: 0,
                          backgroundColor: 'var(--bg-card)',
                          border: '1px solid var(--border-light)',
                          borderRadius: 8,
                          marginTop: 6,
                          maxHeight: 200,
                          overflowY: 'auto',
                          zIndex: 1600,
                          boxShadow: '0 10px 18px rgba(0,0,0,0.10)'
                        }}
                      >
                        {phoneSuggestions.map((row, idx) => (
                          <div
                            key={row.id ?? `${row.phone}-${idx}`}
                            onMouseDown={(ev) => ev.preventDefault()}
                            onClick={() => pickPhoneSuggestion(row)}
                            onMouseEnter={() => setPhoneSuggestionIndex(idx)}
                            style={{
                              padding: '10px 12px',
                              cursor: 'pointer',
                              backgroundColor: phoneSuggestionIndex === idx ? 'var(--primary-subtle)' : 'transparent',
                              borderBottom: idx < phoneSuggestions.length - 1 ? '1px solid var(--border-light)' : 'none'
                            }}
                          >
                            <div style={{ fontWeight: 800, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace' }}>
                              {row.phone}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                              {row.name || '—'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                    {t('customers.name') || 'Customer name'}
                  </div>
                  <input
                    type="text"
                    value={quickCustomerName}
                    onChange={(e) => setQuickCustomerName(e.target.value)}
                    placeholder="Customer name"
                    className="sales-barcode-scan-field"
                    style={{ paddingTop: 8, paddingBottom: 8 }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10, alignItems: 'end' }}>
                {showSalesVehicleType && (
                <div style={{ flex: '1 1 180px', minWidth: 180 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                    {uiLabels.vehicleType || t('sales.vehicleType') || 'Vehicle type'}
                  </div>
                  <select
                    value={quickVehicleTypeId}
                    onChange={(e) => setQuickVehicleTypeId(e.target.value)}
                    className="sales-barcode-scan-field"
                    style={{ paddingTop: 8, paddingBottom: 8, minHeight: 40, fontSize: 15 }}
                  >
                    <option value="">{t('common.none') || '—'}</option>
                    {vehicleTypes.map((vt) => (
                      <option key={vt.id} value={String(vt.id)}>
                        {(vt.icon || '').toString().trim() ? `${vt.icon} ` : ''}{vt.name}
                      </option>
                    ))}
                  </select>
                </div>
                )}

                {showSalesVehicleNumber && (
                <div style={{ flex: '2 1 200px', minWidth: 200 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                    {uiLabels.vehicleNumber || t('sales.vehicleNumber') || 'Vehicle number'}
                  </div>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      value={quickVehicleNumber}
                      onChange={(e) => {
                        setQuickVehicleNumber(formatVehicleNumber(e.target.value));
                        setShowVehicleSuggestions(true);
                        setVehicleSuggestionIndex(-1);
                      }}
                      onFocus={() => {
                        if (quickVehicleOptions.length > 0) setShowVehicleSuggestions(true);
                      }}
                      onBlur={() => {
                        // allow click selection
                        setTimeout(() => {
                          setShowVehicleSuggestions(false);
                          setVehicleSuggestionIndex(-1);
                        }, 150);
                      }}
                      onKeyDown={(e) => {
                        if (!showVehicleSuggestions || filteredVehicleOptions.length === 0) return;
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setVehicleSuggestionIndex((i) => Math.min(i + 1, filteredVehicleOptions.length - 1));
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setVehicleSuggestionIndex((i) => Math.max(i - 1, 0));
                        } else if (e.key === 'Enter') {
                          if (vehicleSuggestionIndex >= 0 && filteredVehicleOptions[vehicleSuggestionIndex]) {
                            e.preventDefault();
                            pickVehicle(filteredVehicleOptions[vehicleSuggestionIndex]);
                          }
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setShowVehicleSuggestions(false);
                          setVehicleSuggestionIndex(-1);
                        }
                      }}
                      placeholder={t('sales.vehicleNumberPlaceholder') || 'ABC-1234'}
                      className="sales-barcode-scan-field"
                      style={{ paddingTop: 8, paddingBottom: 8 }}
                    />

                    {showVehicleSuggestions && filteredVehicleOptions.length > 0 && (
                      <div
                        ref={vehicleSuggestionsRef}
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          right: 0,
                          backgroundColor: 'var(--bg-card)',
                          border: '1px solid var(--border-light)',
                          borderRadius: 8,
                          marginTop: 6,
                          maxHeight: 180,
                          overflowY: 'auto',
                          zIndex: 1500,
                          boxShadow: '0 10px 18px rgba(0,0,0,0.10)'
                        }}
                      >
                        {filteredVehicleOptions.map((v, idx) => (
                          <div
                            key={`${v}-${idx}`}
                            onMouseDown={(ev) => ev.preventDefault()}
                            onClick={() => pickVehicle(v)}
                            onMouseEnter={() => setVehicleSuggestionIndex(idx)}
                            style={{
                              padding: '10px 12px',
                              cursor: 'pointer',
                              backgroundColor: vehicleSuggestionIndex === idx ? 'var(--primary-subtle)' : 'transparent',
                              borderBottom: idx < filteredVehicleOptions.length - 1 ? '1px solid var(--border-light)' : 'none',
                              fontWeight: 700
                            }}
                          >
                            {v}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                )}

                {showSalesCurrentKm && (
                <div style={{ flex: '1 1 120px', minWidth: 120 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                    {uiLabels.currentKm || t('sales.currentKm') || 'Current KM'}
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={quickCurrentKm}
                    onChange={(e) => setQuickCurrentKm(e.target.value)}
                    placeholder={t('sales.currentKmPlaceholder') || '0'}
                    className="sales-barcode-scan-field"
                    style={{ paddingTop: 8, paddingBottom: 8 }}
                  />
                </div>
                )}

                <button
                  type="button"
                  onClick={handleAddVehicleNow}
                  disabled={!normalizeMobile10(quickCustomerPhone) || !(quickVehicleNumber || '').toString().trim()}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-light)',
                    backgroundColor: (!normalizeMobile10(quickCustomerPhone) || !(quickVehicleNumber || '').toString().trim()) ? 'var(--secondary)' : 'var(--primary)',
                    color: (!normalizeMobile10(quickCustomerPhone) || !(quickVehicleNumber || '').toString().trim()) ? 'var(--text-muted)' : '#fff',
                    cursor: (!normalizeMobile10(quickCustomerPhone) || !(quickVehicleNumber || '').toString().trim()) ? 'not-allowed' : 'pointer',
                    fontWeight: 800,
                    height: 40,
                    whiteSpace: 'nowrap'
                  }}
                >
                  {t('common.add') || 'Add'}
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                <h2 className="sales-heading-2" style={{ margin: 0, color: mode === 'DUMMY' ? 'var(--accent-primary)' : 'inherit' }}>
                  {mode === 'DUMMY' ? '' : (t('sales.screenA') || 'Screen A: Scan Item')}
                </h2>
              </div>

              {mode === 'DUMMY' ? (
                /* Screen B: Manual + Barcode (with suggestions like Screen A) */
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(8px, 1.2vw, 12px)', position: 'relative', flexShrink: 0 }}>
                  {/* Combined: Scan barcode or type product name */}
                  <div style={{ position: 'relative' }}>
                    <input
                      ref={dummyBarcodeRef}
                      type="text"
                      value={barcode}
                      onChange={(e) => {
                        const value = e.target.value;
                        setBarcode(value);
                        if (value.length >= 2) {
                          searchScanProducts(value);
                        } else {
                          setShowScanAutocomplete(false);
                          setScanAutocompleteQuery(value);
                        }
                      }}
                      placeholder="Scan or type product"
                      className={`sales-barcode-scan-field sales-scan-input ${shakeField === 'name' ? 'shake-animation' : ''}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (showScanAutocomplete && scanAutocompleteProducts.length > 0) {
                            if (selectedScanIndex >= 0) {
                              handleAddScanProduct(scanAutocompleteProducts[selectedScanIndex]);
                            } else {
                              handleAddScanProduct(scanAutocompleteProducts[0]);
                            }
                            return;
                          }
                          if (barcode.trim()) {
                            handleBarcodeAutoSubmit(barcode.trim());
                            setBarcode('');
                          }
                        }
                      }}
                      autoFocus
                    />
                    <div style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.8rem', pointerEvents: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
                      SCAN <kbd className="sales-shortcut-kbd">Alt+S</kbd>
                    </div>
                    {/* Screen B scan suggestions - directly under scan input */}
                    {(showScanAutocomplete || scanLoading) && (
                      <div style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        backgroundColor: 'var(--bg-card)',
                        border: '1px solid var(--border-light)',
                        borderRadius: '4px',
                        maxHeight: '200px',
                        overflowY: 'auto',
                        zIndex: 1000,
                        boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
                        marginTop: '2px'
                      }}>
                        {scanLoading && scanAutocompleteProducts.length === 0 && (
                          <div style={{ padding: '10px', color: 'var(--text-muted)', fontStyle: 'italic' }}>Searching...</div>
                        )}
                        {scanAutocompleteProducts.map((product, index) => (
                          <div
                            key={product._rowKey ?? product.id}
                            onClick={() => handleAddScanProduct(product)}
                            style={{
                              padding: '10px',
                              cursor: 'pointer',
                              backgroundColor: selectedScanIndex === index ? 'var(--primary-subtle)' : 'var(--bg-card)',
                              borderBottom: index < scanAutocompleteProducts.length - 1 ? '1px solid var(--border-light)' : 'none',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center'
                            }}
                            onMouseEnter={() => setSelectedScanIndex(index)}
                          >
                            <div>
                              <div style={{ fontWeight: '600', fontSize: '14px' }}>{product.name}</div>
                              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{product.description || 'No description'}</div>
                              {product.priceOptionLabel && (
                                <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>{product.priceOptionLabel}: {formatCurrency(product.price, settings.currency)}</div>
                              )}
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontWeight: '600', color: 'var(--success)' }}>{formatCurrency(product.price ?? product.suggestedSellingPrice ?? product.sellingPrice ?? product.price, settings.currency || 'USD')}</div>
                              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{product.categoryName || 'Uncategorized'}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Hint removed to save vertical space */}

                  {pendingScannedBarcode && (
                    <div style={{ fontSize: '12px', color: 'var(--primary)', backgroundColor: 'var(--primary-subtle)', padding: '8px 12px', borderRadius: '8px', marginBottom: '4px' }}>
                      {t('sales.barcodeNotFoundAddAsDummy') || `Barcode "${pendingScannedBarcode}" not in system. Edit name above if needed, then enter Qty & Price below and add.`}
                    </div>
                  )}
                  <form
                    onSubmit={handleDummySubmit}
                    className={`sales-manual-area sales-manual-area--screen-b ${showSalesUnit ? '' : 'sales-manual-area--no-unit'}`}
                    style={{ flexShrink: 0, minWidth: 0 }}
                  >
                    {/* Three explicit rows: same 3-col grid each row — avoids misaligned auto-placement */}
                    <div className="sales-manual-row sales-manual-row--labels">
                      <label className="sales-manual-label" htmlFor="screen-b-qty">{t('sales.quantity') || 'Qty'}</label>
                      {showSalesUnit && (
                        <label className="sales-manual-label" htmlFor="screen-b-uom">{t('products.unit') || t('sales.unit') || 'Unit'}</label>
                      )}
                      <label className="sales-manual-label" htmlFor="screen-b-price">{t('sales.price') || 'Price'}</label>
                      <label className="sales-manual-label" htmlFor="screen-b-discount">
                        {t('sales.discount') || 'Discount'}
                      </label>
                    </div>
                    <div className="sales-manual-row sales-manual-row--inputs">
                      <input
                        id="screen-b-qty"
                        ref={dummyQtyRef}
                        type="number"
                        min="1"
                        value={dummyQty}
                        onChange={(e) => setDummyQty(e.target.value)}
                        className={`sales-manual-field ${shakeField === 'qty' ? 'shake-animation' : ''}`}
                      />
                      {showSalesUnit && (
                        <UOMDropdown
                          id="screen-b-uom"
                          name="screenBUom"
                          value={dummyUnit}
                          onChange={(shortName) => setDummyUnit(shortName || 'pcs')}
                          className="sales-manual-field"
                        />
                      )}
                      <input
                        id="screen-b-price"
                        ref={dummyPriceRef}
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        value={dummyPrice}
                        onChange={(e) => setDummyPrice(e.target.value)}
                        className={`sales-manual-field ${shakeField === 'price' ? 'shake-animation' : ''}`}
                      />
                      <div className="sales-manual-area__discount-row">
                        <input
                          id="screen-b-discount"
                          ref={dummyDiscountRef}
                          type="text"
                          inputMode="decimal"
                          pattern="[0-9]*[.,]?[0-9]*"
                          placeholder="0"
                          value={dummyDiscount}
                          onChange={(e) => setDummyDiscount(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              handleDummySubmit(e);
                            } else if (e.key === 'f' || e.key === 'F') {
                              e.preventDefault();
                              setDummyDiscountMode('fixed');
                            } else if (e.key === 'p' || e.key === 'P') {
                              e.preventDefault();
                              setDummyDiscountMode('percentage');
                            }
                          }}
                          className="sales-manual-field sales-manual-field--discount-input"
                          title={t('sales.discountFieldHint') || 'F = fixed amount, P = percentage'}
                        />
                        <div className="sales-manual-area__discount-mode-toggle">
                          <button
                            type="button"
                            onClick={() => setDummyDiscountMode('fixed')}
                            style={{
                              padding: '6px 8px',
                              fontSize: '11px',
                              fontWeight: '600',
                              border: 'none',
                              background: dummyDiscountMode === 'fixed' ? 'var(--primary)' : 'transparent',
                              color: dummyDiscountMode === 'fixed' ? '#fff' : 'var(--text-muted)',
                              cursor: 'pointer'
                            }}
                            title={t('sales.discountFixed') || 'Fixed amount (F)'}
                          >
                            {settings.currency === 'RS' ? 'Rs' : '$'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDummyDiscountMode('percentage')}
                            style={{
                              padding: '6px 8px',
                              fontSize: '11px',
                              fontWeight: '600',
                              border: 'none',
                              borderLeft: '1px solid var(--border-light)',
                              background: dummyDiscountMode === 'percentage' ? 'var(--primary)' : 'transparent',
                              color: dummyDiscountMode === 'percentage' ? '#fff' : 'var(--text-muted)',
                              cursor: 'pointer'
                            }}
                            title={t('sales.discountPercent') || 'Percentage (P)'}
                          >
                            %
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="sales-manual-row sales-manual-row--hints">
                      <span className="sales-manual-row__hint-spacer" aria-hidden="true" />
                      {showSalesUnit && <span className="sales-manual-row__hint-spacer" aria-hidden="true" />}
                      <span className="sales-manual-row__hint-spacer" aria-hidden="true" />
                      <div className="sales-manual-area__discount-hints" role="note">
                        <kbd className="sales-shortcut-kbd sales-shortcut-kbd--hint">Alt+I</kbd>
                        <kbd className="sales-shortcut-kbd sales-shortcut-kbd--hint">F</kbd>
                        <kbd className="sales-shortcut-kbd sales-shortcut-kbd--hint">P</kbd>
                        <span className="sales-manual-area__discount-hints-label">
                          ({t('sales.discountFixed') || 'Fixed'} / %)
                        </span>
                      </div>
                    </div>
                  </form>
                  {/* Below Qty / Price / Discount (+ hints); outside form so layout stays reliable */}
                  <div className="sales-screen-b-description-block">
                    <label className="sales-manual-label" htmlFor="screen-b-description">{t('sales.description') || 'Description'}</label>
                    <textarea
                      id="screen-b-description"
                      ref={dummyDescriptionRef}
                      value={dummyDescription}
                      onChange={(e) => setDummyDescription(e.target.value)}
                      rows={2}
                      placeholder={t('sales.descriptionPlaceholder') || 'Optional note for this line'}
                      className="sales-manual-field sales-manual-field--description sales-screen-b-description-textarea"
                      autoComplete="off"
                    />
                  </div>
                </div>
              ) : (
                /* Screen A: Standard Barcode Listener */
                <form onSubmit={(e) => {
                  e.preventDefault();
                  handleBarcodeAutoSubmit(barcode);
                }} style={{ display: 'flex', flexDirection: 'column', gap: '8px', position: 'relative' }}>
                  <input
                    ref={barcodeInputRef}
                    type="text"
                    value={barcode}
                    onChange={(e) => {
                      const value = e.target.value;
                      handleBarcodeChange(e);

                      // Show product autocomplete when typing 3+ letters
                      if (value.length >= 3) {
                        searchScanProducts(value);
                      } else {
                        setShowScanAutocomplete(false);
                        setScanAutocompleteQuery(value);
                      }
                    }}
                    onKeyDown={(e) => {
                      // Handle Enter key for autocomplete selection
                      if (e.key === 'Enter' && showScanAutocomplete && scanAutocompleteProducts.length > 0) {
                        e.preventDefault();
                        if (selectedScanIndex >= 0) {
                          handleAddScanProduct(scanAutocompleteProducts[selectedScanIndex]);
                        } else {
                          // Add first result if nothing selected
                          handleAddScanProduct(scanAutocompleteProducts[0]);
                        }
                      } else {
                        handleBarcodeKeyDown(e);
                      }
                    }}
                  placeholder={mode === 'DUMMY' ? t('sales.scanDummyPlaceholder') : t('sales.scanPlaceholder')}
                    className="sales-barcode-scan-field sales-scan-input"
                    autoFocus
                    disabled={isProcessing}
                  />

                  {/* Scan Autocomplete Dropdown */}
                  {(showScanAutocomplete || scanLoading) && (
                    <div style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      backgroundColor: 'var(--bg-card)',
                      border: '1px solid var(--border-light)',
                      borderRadius: '4px',
                      maxHeight: '200px',
                      overflowY: 'auto',
                      zIndex: 1000,
                      boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
                      marginTop: '2px'
                    }}>
                      {scanLoading && scanAutocompleteProducts.length === 0 && (
                        <div style={{ padding: '10px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          Searching...
                        </div>
                      )}
                      {scanAutocompleteProducts.map((product, index) => (
                        <div
                          key={product._rowKey ?? product.id}
                          onClick={() => handleAddScanProduct(product)}
                          style={{
                            padding: '10px',
                            cursor: 'pointer',
                            backgroundColor: selectedScanIndex === index ? 'var(--primary-subtle)' : 'var(--bg-card)',
                            borderBottom: index < scanAutocompleteProducts.length - 1 ? '1px solid var(--border-light)' : 'none',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}
                          onMouseEnter={() => setSelectedScanIndex(index)}
                        >
                          <div>
                            <div style={{ fontWeight: '600', fontSize: '14px' }}>{product.name}</div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{product.description || 'No description'}</div>
                            {product.priceOptionLabel && (
                              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>{product.priceOptionLabel}: {formatCurrency(product.price, settings.currency)}</div>
                            )}
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: '600', color: 'var(--success)' }}>{formatCurrency(product.price ?? product.suggestedSellingPrice ?? product.sellingPrice ?? product.price, settings.currency || 'USD')}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{product.categoryName || 'Uncategorized'}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label htmlFor="qty-input" style={{ fontSize: '14px', fontWeight: '500' }}>Qty:</label>
                    <input
                      id="qty-input"
                      type="number"
                      min="1"
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                      style={{ padding: '6px', border: '1px solid var(--border-light)', borderRadius: '4px', fontSize: '14px', width: '60px', background: 'var(--bg-card)', color: 'var(--text-main)' }}
                      disabled={isProcessing}
                    />
                    <button
                      type="button"
                      onClick={() => handleBarcodeAutoSubmit(barcode)}
                      className="sales-button sales-button-primary"
                      disabled={isProcessing}
                    >
                      {isProcessing ? 'Adding...' : 'Add Item'}
                    </button>
                  </div>
                </form>
              )}

              {/* After barcode scan: show when suggested (batch/GRN) price was used and differs from product price */}
              {scanPriceSuggestionMessage && (
                <div
                  role="status"
                  style={{
                    marginTop: '8px',
                    padding: '8px 12px',
                    background: 'var(--bg-main)',
                    border: '1px solid var(--border-light)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: 'var(--text-secondary)'
                  }}
                >
                  <span style={{ fontWeight: '600', color: 'var(--text-main)' }}>{scanPriceSuggestionMessage.productName}</span>
                  {scanPriceSuggestionMessage.suggestedPrice !== scanPriceSuggestionMessage.productPrice ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px' }}>
                      <div>{t('sales.suggestedPriceFromBatch')}: {formatCurrency(scanPriceSuggestionMessage.suggestedPrice, settings.currency || 'USD')}</div>
                      <div>{t('sales.productPrice')}: {formatCurrency(scanPriceSuggestionMessage.productPrice, settings.currency || 'USD')}</div>
                    </div>
                  ) : (
                    <span style={{ marginTop: '4px', display: 'block' }}>{t('sales.addedAtSuggestedPrice', {
                      suggested: formatCurrency(scanPriceSuggestionMessage.suggestedPrice, settings.currency || 'USD'),
                      productPrice: formatCurrency(scanPriceSuggestionMessage.productPrice, settings.currency || 'USD')
                    })}</span>
                  )}
                </div>
              )}
            </div>

            {/* Quick Actions - fixed below scrollable form so buttons never overlap fields */}
            <div
              className={`sales-quick-actions-wrap${mode === 'DUMMY' ? ' sales-quick-actions-wrap--screen-b' : ''}`}
              style={{
                flexShrink: 0,
                marginTop: '0.5rem',
                paddingTop: mode === 'DUMMY' ? 'clamp(6px, 1vw, 10px)' : 'clamp(12px, 2vw, 16px)',
                borderTop: '1px solid var(--border-light)'
              }}
            >
              <h2 className="sales-heading-2" style={{ marginBottom: mode === 'DUMMY' ? 'clamp(4px, 1vw, 8px)' : 'clamp(8px, 1.5vw, 12px)' }}>{t('sales.quickActions')}</h2>
              <div className="quick-actions-grid" style={{ marginBottom: mode === 'DUMMY' ? 'clamp(6px, 1vw, 10px)' : 'clamp(12px, 2vw, 16px)' }}>
                <button
                  type="button"
                  onClick={() => setIsHistoryOpen(true)}
                  className="sales-button quick-action-btn quick-action-btn--qa-primary quick-action-btn--wrap quick-action-btn--inline"
                  style={quickActionBtnStyle(QUICK_ACTION_INLINE.history, mode === 'DUMMY')}
                >
                  <span>{t('sales.historyQuickAction')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsHelpDemoOpen(true)}
                  className="sales-button quick-action-btn quick-action-btn--qa-warning quick-action-btn--wrap quick-action-btn--inline"
                  style={quickActionBtnStyle(QUICK_ACTION_INLINE.help, mode === 'DUMMY')}
                >
                  <span>{t('sales.helpDemoQuickAction')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event('pos-open-search-modal'))}
                  className="sales-button quick-action-btn quick-action-btn--qa-info quick-action-btn--wrap quick-action-btn--inline"
                  style={quickActionBtnStyle(QUICK_ACTION_INLINE.search, mode === 'DUMMY')}
                >
                  <span>{t('sales.searchProductF2')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event('pos-open-quick-product-modal'))}
                  className="sales-button quick-action-btn quick-action-btn--qa-success-solid quick-action-btn--wrap quick-action-btn--inline"
                  style={quickActionBtnStyle(QUICK_ACTION_INLINE.quick, mode === 'DUMMY')}
                >
                  <span>{t('sales.quickItemF8')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsReturnMode(!isReturnMode)}
                  className={`sales-button quick-action-btn quick-action-btn--wrap quick-action-btn--inline ${isReturnMode ? 'quick-action-btn--qa-return-active' : 'quick-action-btn--qa-return'}`}
                  style={{
                    gridColumn: 'span 2',
                    WebkitTextFillColor: isReturnMode ? 'var(--qa-return-active-fg)' : 'var(--qa-return-fg)',
                    background: isReturnMode ? 'var(--qa-return-active-bg)' : 'var(--danger-subtle)',
                    color: isReturnMode ? 'var(--qa-return-active-fg)' : 'var(--qa-return-fg)',
                    border: isReturnMode ? '1px solid var(--qa-return-active-border)' : '1px solid var(--qa-return-border)',
                    ...(mode === 'DUMMY'
                      ? { minHeight: 26, paddingTop: 5, paddingBottom: 5, paddingLeft: 10, paddingRight: 10, fontSize: '0.72rem' }
                      : {}),
                  }}
                >
                  <span>{isReturnMode ? t('sales.exitReturnModeQuickAction') : t('sales.returnModeQuickAction')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Center Panel - Current Transaction */}
          <div className="sales-center-panel" style={{ overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: 'clamp(12px, 2vw, 16px)', flexShrink: 0 }}>
              <h2 className="sales-heading-2">{t('sales.currentTransaction')}</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {warehouses.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <label className="sales-text" style={{ whiteSpace: 'nowrap' }}>
                      {t('warehouse.selectWarehouse')}
                      <kbd style={{ marginLeft: 6, fontSize: 11, padding: '1px 5px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>Alt+W</kbd>:
                    </label>
                    <div className="sales-warehouse-select" style={{ display: 'inline-flex', alignItems: 'center', background: 'var(--secondary)', border: '1px solid var(--border-light)', borderRadius: 6, padding: '2px' }}>
                      <select
                        ref={warehouseSelectRef}
                        value={selectedWarehouseId || ''}
                        onChange={(e) => handleWarehouseChange(e.target.value)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 4,
                          border: 'none',
                          background: 'transparent',
                          fontSize: '0.875rem',
                          minWidth: '140px',
                          outline: 'none',
                          color: 'var(--text-main)'
                        }}
                        title={t('rbac.checkOtherWarehouses')}
                      >
                        {warehouses.map((wh) => (
                          <option key={wh.id} value={wh.id}>{wh.name || wh.code || wh.id}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
                <span className="sales-text" style={{ color: 'var(--text-muted)' }}>{cart.length} items in cart</span>
              </div>
            </div>

            {/* Customer / Vehicle summary */}
            {(normalizeMobile10(quickCustomerPhone) || quickVehicleOptions.length > 0 || (quickVehicleNumber || '').toString().trim()) && (
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                alignItems: 'center',
                marginTop: -8,
                marginBottom: 10
              }}>
                {normalizeMobile10(quickCustomerPhone) && (
                  <div style={{ padding: '6px 10px', borderRadius: 999, background: 'var(--secondary)', border: '1px solid var(--border-light)', fontSize: 12 }}>
                    <span style={{ color: 'var(--text-muted)', marginRight: 6 }}>Phone</span>
                    <span style={{ fontWeight: 800, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace' }}>
                      {normalizeMobile10(quickCustomerPhone)}
                    </span>
                  </div>
                )}
                {(() => {
                  const v = (quickVehicleNumber || '').toString().trim();
                  const all = Array.from(new Set([v, ...quickVehicleOptions].map(x => (x || '').toString().trim()).filter(Boolean)));
                  if (all.length === 0) return null;
                  const phone10 = normalizeMobile10(quickCustomerPhone);
                  return (
                    <div style={{ padding: '6px 10px', borderRadius: 14, background: 'var(--primary-subtle)', border: '1px solid var(--border-light)', fontSize: 12 }}>
                      <span style={{ color: 'var(--text-muted)', marginRight: 8 }}>Vehicle</span>
                      <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 6, verticalAlign: 'middle' }}>
                        {all.map((veh) => (
                          <span
                            key={veh}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '3px 8px',
                              borderRadius: 999,
                              background: 'var(--bg-card)',
                              border: '1px solid var(--border-light)',
                              fontWeight: 800
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => pickVehicle(veh)}
                              title="Edit (load into field)"
                              style={{ background: 'transparent', border: 'none', padding: 0, margin: 0, cursor: 'pointer', font: 'inherit', fontWeight: 800, color: 'inherit' }}
                            >
                              {veh}
                            </button>
                            {phone10 && (
                              <button
                                type="button"
                                onClick={() => {
                                  removeVehicleForMobile(phone10, veh);
                                  const map = getMobileVehicleMap();
                                  const list = Array.isArray(map[phone10]) ? map[phone10] : [];
                                  setQuickVehicleOptions(list);
                                  if ((quickVehicleNumber || '').toString().trim() === veh) setQuickVehicleNumber('');
                                }}
                                title="Remove"
                                style={{
                                  width: 18,
                                  height: 18,
                                  borderRadius: 6,
                                  border: '1px solid var(--border-light)',
                                  background: 'var(--secondary)',
                                  cursor: 'pointer',
                                  lineHeight: '16px',
                                  fontWeight: 900,
                                  padding: 0
                                }}
                              >
                                ×
                              </button>
                            )}
                          </span>
                        ))}
                      </span>
                    </div>
                  );
                })()}
              </div>
            )}

            <div ref={cartTableContainerRef} className="cart-table-container" style={{ overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden' }}>
              {cart.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 'clamp(30px, 6vw, 40px) 0', color: 'var(--text-muted)' }} className="sales-text">No items in cart</div>
              ) : (
                <table className="cart-table">
                  <thead>
                    <tr>
                      <th>{t('sales.productName')}</th>
                      <th style={{ textAlign: 'right' }}>{t('sales.price')}</th>
                      <th style={{ textAlign: 'right' }}>{t('sales.discount')}</th>
                      <th style={{ textAlign: 'center' }}>{t('sales.quantity')}</th>
                      {showSalesUnit && (
                        <th style={{ textAlign: 'center' }}>{t('products.unit') || t('sales.unit') || 'Unit'}</th>
                      )}
                      <th style={{ textAlign: 'center' }}>{t('sales.actions') || 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentCartItems.map((item, index) => {
                      const absoluteIndex = (cartPage - 1) * itemsPerCartPage + index;
                      const isFocused = focusedRow === absoluteIndex;
                      return (
                        <tr
                          key={`cart-${absoluteIndex}-${item.id}-${item.price ?? ''}`}
                          style={{
                            borderBottom: '1px solid var(--border-light)',
                            backgroundColor: isFocused ? 'var(--primary-subtle)' : (productStockStatus[item.productId] === 'out-of-stock' ? 'var(--primary-subtle)' : 'transparent'),
                            borderLeft: isFocused ? '4px solid var(--primary)' : (productStockStatus[item.productId] === 'out-of-stock' ? '4px solid var(--danger)' : '4px solid transparent'),
                            cursor: 'pointer',
                            transition: 'background-color 0.2s',
                            opacity: productStockStatus[item.productId] === 'out-of-stock' ? 0.8 : 1
                          }}
                          onClick={() => handleRowClick(absoluteIndex)}
                        >
                          <td>
                            <div className="sales-text" style={{
                              fontWeight: '600',
                              color: isFocused ? 'var(--primary)' : (productStockStatus[item.productId] === 'out-of-stock' ? 'var(--danger)' : 'var(--text-main)')
                            }}>
                              {item.name || 'Unknown'}
                              {productStockStatus[item.productId] === 'out-of-stock' && (
                                <span style={{
                                  marginLeft: '8px',
                                  fontSize: '0.75rem',
                                  color: 'var(--danger)',
                                  fontWeight: '700',
                                  backgroundColor: 'var(--primary-subtle)',
                                  padding: '2px 6px',
                                  borderRadius: '4px'
                                }}>
                                  OUT OF STOCK
                                </span>
                              )}
                            </div>
                            {item.description ? (
                              <div className="sales-text-small" style={{ color: 'var(--text-muted)', marginTop: '4px', fontStyle: 'italic' }}>
                                {item.description}
                              </div>
                            ) : null}
                            <div className="sales-text-small" style={{ color: 'var(--text-muted)' }}>
                              {item.barcode}
                              {cartItemTimestamps[item.productId] && (
                                <div style={{
                                  fontSize: '0.7rem',
                                  color: 'var(--text-muted)',
                                  marginTop: '2px',
                                  fontStyle: 'italic'
                                }}>
                                  Added: {cartItemTimestamps[item.productId]}
                                </div>
                              )}
                              {barcodeScanTimestamps[item.barcode] && (
                                <div style={{
                                  fontSize: '0.7rem',
                                  color: 'var(--primary)',
                                  marginTop: '1px',
                                  fontWeight: '500'
                                }}>
                                  Scanned: {barcodeScanTimestamps[item.barcode]}
                                </div>
                              )}
                              {productStockStatus[item.productId] === 'low-stock' && (
                                <div style={{
                                  fontSize: '0.7rem',
                                  color: 'var(--warning)',
                                  marginTop: '4px',
                                  fontWeight: '500'
                                }}>
                                  {t('rbac.checkOtherWarehouses')}
                                </div>
                              )}
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '600' }} className="sales-text">{settings.currency === 'RS' ? 'Rs' : settings.currency}{Number(item.price || 0).toFixed(2)}</td>
                          <td style={{ textAlign: 'right', fontWeight: '600' }} className="sales-text">
                            {formatCurrency(getLineDiscount ? getLineDiscount(item) : (item.discount || 0), settings.currency || 'USD')}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className="sales-text-small" style={{
                              padding: 'clamp(2px, 0.4vw, 4px) clamp(6px, 1.2vw, 8px)',
                              backgroundColor: isFocused ? 'var(--bg-card)' : 'var(--secondary)',
                              borderRadius: 'clamp(4px, 0.8vw, 6px)',
                              fontWeight: '700',
                              display: 'inline-block'
                            }}>
                              {item.quantity}
                            </span>
                          </td>
                          {showSalesUnit && (
                            <td style={{ textAlign: 'center' }}>
                              <span className="sales-text-small" style={{
                                padding: 'clamp(2px, 0.4vw, 4px) clamp(6px, 1.2vw, 8px)',
                                backgroundColor: isFocused ? 'var(--bg-card)' : 'var(--secondary)',
                                borderRadius: 'clamp(4px, 0.8vw, 6px)',
                                fontWeight: '700',
                                display: 'inline-block'
                              }}>
                                {(item.unit || item.uom || item.unitName || item.baseUnitShortName || '-')}
                              </span>
                            </td>
                          )}
                          <td style={{ textAlign: 'center' }}>
                            {item.isManualEntry && item.barcode && !String(item.barcode).startsWith('DUM-') && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sessionStorage.setItem('quickAddInitialData', JSON.stringify({
                                    barcode: item.barcode,
                                    name: item.name,
                                    sellingPrice: String(item.price || 0)
                                  }));
                                  sessionStorage.setItem('quickAddSaveOnly', '1');
                                  window.dispatchEvent(new Event('pos-open-quick-product-modal'));
                                }}
                                className="sales-button"
                                style={{
                                  padding: 'clamp(4px, 0.8vw, 6px) clamp(8px, 1.5vw, 12px)',
                                  marginRight: '6px',
                                  backgroundColor: isFocused ? 'var(--success)' : 'var(--primary-subtle)',
                                  color: isFocused ? '#fff' : 'var(--primary)',
                                  minWidth: 'auto',
                                  fontSize: '11px'
                                }}
                                title={t('sales.saveAsProduct') || 'Save as product (appears in Products tab)'}
                              >
                                {t('sales.saveAsProduct') || 'Save as product'}
                              </button>
                            )}
                            <button
                              onClick={(e) => { e.stopPropagation(); removeItem(item.id, item.price); }}
                              className="sales-button sales-button-danger"
                              style={{
                                padding: 'clamp(4px, 0.8vw, 6px) clamp(8px, 1.5vw, 12px)',
                                backgroundColor: isFocused ? 'var(--danger)' : 'var(--primary-subtle)',
                                color: isFocused ? '#fff' : 'var(--danger)',
                                minWidth: 'auto',
                                width: 'auto'
                              }}
                            >
                              {t('sales.remove')}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Cart Pagination - always show so current transaction is clearly paged */}
            {cart.length > 0 && (
              <div style={{ padding: '8px 12px', borderTop: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', backgroundColor: 'var(--secondary)', flexShrink: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px' }}>
                  <button disabled={cartPage === 1} onClick={() => setCartPage(p => Math.max(1, p - 1))} style={{ padding: '4px 10px', border: '1px solid var(--border-light)', borderRadius: '4px', background: 'var(--bg-card)', color: 'var(--text-main)', cursor: cartPage === 1 ? 'not-allowed' : 'pointer' }}>PREV</button>
                  <span style={{ fontSize: '12px', fontWeight: '700' }}>PAGE {cartPage} / {cartTotalPages}</span>
                  <button disabled={cartPage >= cartTotalPages} onClick={() => setCartPage(p => Math.min(cartTotalPages, p + 1))} style={{ padding: '4px 10px', border: '1px solid var(--border-light)', borderRadius: '4px', background: 'var(--bg-card)', color: 'var(--text-main)', cursor: cartPage >= cartTotalPages ? 'not-allowed' : 'pointer' }}>NEXT</button>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{itemsPerCartPage} items per page</span>
              </div>
            )}
          </div>

          {/* Right Panel - Summary */}
          <div className="sales-right-panel" style={{ overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden' }}>
              <h2 className="sales-heading-2" style={{ marginBottom: 'clamp(8px, 1.5vw, 12px)' }}>{t('sales.summary')}</h2>
            <div className="summary-section" style={{ marginTop: 'clamp(4px, 0.8vw, 8px)', marginBottom: 'clamp(4px, 0.8vw, 8px)' }}>
              <div className="summary-row" style={{ marginBottom: 'clamp(2px, 0.4vw, 4px)' }}>
                <span className="sales-text">{t('sales.itemsInCart')}:</span>
                <span className="sales-text">{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>
              </div>
              <div className="summary-row" style={{ marginBottom: 'clamp(2px, 0.4vw, 4px)' }}>
                <span className="sales-text">{t('sales.subtotal') || 'Subtotal'}:</span>
                <span className="sales-text">{formatCurrency(total || 0, settings.currency || 'USD')}</span>
              </div>
              <div className="summary-row" style={{ marginBottom: 'clamp(2px, 0.4vw, 4px)' }}>
                <span className="sales-text">{t('sales.totalDiscount') || 'Total discount'}:</span>
                <span className="sales-text">{formatCurrency(discount || 0, settings.currency || 'USD')}</span>
              </div>
              <div className="summary-row summary-total" style={{ marginBottom: 'clamp(6px, 1.2vw, 10px)', paddingBottom: 'clamp(4px, 0.8vw, 6px)', borderBottom: '1px solid var(--border-light)' }}>
                <span>{t('sales.total')}:</span>
                <span>{formatCurrency(netTotal || 0, settings.currency || 'USD')}</span>
              </div>
              <div className="summary-row summary-row--transaction-discount">
                <label htmlFor="overall-discount" className="summary-row__label summary-row__label--full">
                  {t('sales.transactionDiscount')}
                  <kbd className="sales-shortcut-kbd" title={t('sales.focusTransactionDiscount') || 'Focus transaction discount field'}>Alt+T</kbd>:
                </label>
                <div className="summary-row__controls" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--secondary)', border: '1px solid var(--border-light)', borderRadius: 6, padding: '2px' }}>
                  <button
                    type="button"
                    onClick={() => setDiscountMode('fixed')}
                    title={t('sales.discountFixed') || 'Fixed amount (F)'}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 4,
                      border: 'none',
                      background: discountMode === 'fixed' ? 'var(--primary)' : 'transparent',
                      color: discountMode === 'fixed' ? '#fff' : 'var(--text-main)',
                      fontWeight: 600,
                      fontSize: '12px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    <span style={{ opacity: discountMode === 'fixed' ? 1 : 0.85 }}>{t('sales.discountFixed') || 'Fixed'}</span>
                    <kbd className="sales-shortcut-kbd" style={{ marginLeft: 2 }}>F</kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscountMode('percentage')}
                    title={t('sales.discountPercent') || 'Percentage (P)'}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 4,
                      border: 'none',
                      background: discountMode === 'percentage' ? 'var(--primary)' : 'transparent',
                      color: discountMode === 'percentage' ? '#fff' : 'var(--text-main)',
                      fontWeight: 600,
                      fontSize: '12px',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    <span style={{ opacity: discountMode === 'percentage' ? 1 : 0.85 }}>%</span>
                    <kbd className="sales-shortcut-kbd" style={{ marginLeft: 2 }}>P</kbd>
                  </button>
                </div>
                <input
                  id="overall-discount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={Number(discountInput) || 0}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value) || 0;
                    setDiscountInput(v);
                    if (discountMode === 'fixed') {
                      updateGlobalDiscount(v);
                    } else {
                      const baseTotal = Number(total || 0);
                      const amount = Math.max(0, Math.min(baseTotal, (v / 100) * baseTotal));
                      updateGlobalDiscount(Number.isFinite(amount) ? amount : 0);
                    }
                  }}
                  onKeyDown={(e) => {
                    const k = (e.key || '').toLowerCase();
                    if (k === 'p') {
                      e.preventDefault();
                      setDiscountMode('percentage');
                    } else if (k === 'f') {
                      e.preventDefault();
                      setDiscountMode('fixed');
                    }
                  }}
                  className="sales-input"
                  style={{ width: 'clamp(100px, 12vw, 200px)', minWidth: 100 }}
                  title={t('sales.transactionDiscount')}
                  ref={overallDiscountRef}
                />
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {discountMode === 'fixed' ? t('sales.amount') : '%'}
                </span>
              </div>
              <div className="summary-row summary-row--payment-method">
                <span className="sales-text summary-row__label summary-row__label--full">
                  Sales type:
                  <kbd className="sales-shortcut-kbd" title="Focus Sales type">Alt+Y</kbd>:
                </span>
                <select
                  id="sales-type-select"
                  ref={salesTypeSelectRef}
                  value={salesType}
                  onChange={(e) => setSalesType(e.target.value)}
                  className="sales-input"
                  style={{ width: 'auto', minWidth: 'clamp(110px, 16vw, 180px)', padding: 'clamp(4px, 0.8vw, 6px)' }}
                >
                  {salesTypesList.map((m) => (
                    <option key={m.id} value={m.code}>{m.name}</option>
                  ))}
                </select>
              </div>

              <div className="summary-row summary-row--payment-method">
                <span className="sales-text summary-row__label summary-row__label--full">
                  {t('sales.paymentMethod')}
                  <kbd className="sales-shortcut-kbd" title={t('sales.focusPaymentMethod') || 'Open payment method selector'}>Alt+D</kbd>:
                </span>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="sales-input" style={{ width: 'auto', minWidth: 'clamp(80px, 15vw, 120px)', padding: 'clamp(4px, 0.8vw, 6px)' }}>
                  {paymentMethodsList.map((m) => (
                    <option key={m.id} value={m.code}>{m.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <button
              onClick={handleCompleteSale}
              disabled={cart.length === 0}
              className={`complete-sale-button ${isReturnMode ? 'sales-button-danger' : ''}`}
              style={{ backgroundColor: isReturnMode ? 'var(--danger)' : (cart.length > 0 ? 'var(--success)' : 'var(--text-muted)') }}
            >
              {isReturnMode ? 'Process Return' : 'Complete Sale (F10)'}
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      {isEditRowModalOpen && selectedRowIndex !== null && (
        <EditRowModal isOpen={isEditRowModalOpen} onClose={() => { setIsEditRowModalOpen(false); setSelectedRowIndex(null); }} item={cart[selectedRowIndex]} onUpdate={handleUpdateCartItem} />
      )}

      {/* Alt+N: Add Product To Sales popup – same style as Product Search modal */}
      {showAddProductPopup && mode === 'DUMMY' && (
        <div
          className="product-search-overlay"
          onClick={(e) => { if (e.target === e.currentTarget) setShowAddProductPopup(false); }}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setShowAddProductPopup(false); } }}
          tabIndex={-1}
          role="dialog"
          aria-label="Add Product To Sales"
        >
          <div
            className="product-search-modal"
            style={{ maxWidth: 520 }}
            onClick={e => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAddProductPopupSubmit(e, false); } }}
          >
            <div className="product-search-header">
              <div className="product-search-title">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                Add Product To Sales
              </div>
              <button type="button" onClick={() => setShowAddProductPopup(false)} className="product-search-close" aria-label="Close">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); handleAddProductPopupSubmit(e, false); }} className="product-search-body" style={{ gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>{t('sales.productName') || 'Product name'}</label>
                <div className="product-search-input-wrap">
                  <input
                    ref={popupNameRef}
                    type="text"
                    value={popupName}
                    onChange={e => setPopupName(e.target.value)}
                    placeholder="e.g. Misc Item"
                    className="product-search-input"
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>{t('sales.price') || 'Price'}</label>
                  <div className="product-search-input-wrap">
                    <input type="number" step="0.01" min="0" value={popupPrice} onChange={e => setPopupPrice(e.target.value)} placeholder="0.00" className="product-search-input" />
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>{t('sales.quantity') || 'Qty'}</label>
                  <div className="product-search-input-wrap">
                    <input type="number" min="1" step="1" value={popupQty} onChange={e => setPopupQty(e.target.value)} className="product-search-input" />
                  </div>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                  {t('sales.discount') || 'Discount'} — <kbd style={{ fontSize: 11, padding: '2px 5px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>F</kbd> value <kbd style={{ marginLeft: 4, fontSize: 11, padding: '2px 5px', border: '1px solid var(--border-light)', borderRadius: 4, background: 'var(--secondary)' }}>P</kbd> %
                </label>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" onClick={() => setPopupDiscountMode('fixed')} className="product-search-page-btn" style={{ padding: '6px 12px', background: popupDiscountMode === 'fixed' ? 'var(--primary)' : undefined, color: popupDiscountMode === 'fixed' ? '#fff' : undefined, borderColor: popupDiscountMode === 'fixed' ? 'var(--primary)' : undefined }}>
                      F
                    </button>
                    <button type="button" onClick={() => setPopupDiscountMode('percentage')} className="product-search-page-btn" style={{ padding: '6px 12px', background: popupDiscountMode === 'percentage' ? 'var(--primary)' : undefined, color: popupDiscountMode === 'percentage' ? '#fff' : undefined, borderColor: popupDiscountMode === 'percentage' ? 'var(--primary)' : undefined }}>
                      P
                    </button>
                  </div>
                  <div className="product-search-input-wrap" style={{ flex: 1, minWidth: 100 }}>
                    <input type="text" inputMode="decimal" pattern="[0-9]*[.,]?[0-9]*" value={popupDiscount} onChange={e => setPopupDiscount(e.target.value)} placeholder={popupDiscountMode === 'percentage' ? 'e.g. 10' : '0.00'} className="product-search-input" />
                  </div>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>{t('sales.barcode') || 'Barcode'}</label>
                <div className="product-search-input-wrap">
                  <input type="text" value={popupBarcode} onChange={e => setPopupBarcode(e.target.value)} placeholder={t('sales.optional') || 'Optional'} className="product-search-input" />
                </div>
              </div>
              <div className="product-search-footer" style={{ marginTop: 0, paddingTop: '1rem', borderTop: '1px solid var(--border-light)', flexDirection: 'column', alignItems: 'stretch', gap: '0.75rem' }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <kbd className="product-search-page-btn" style={{ padding: '2px 6px' }}>F</kbd> <kbd className="product-search-page-btn" style={{ padding: '2px 6px' }}>P</kbd>
                  <span>·</span> <kbd className="product-search-page-btn" style={{ padding: '2px 6px' }}>Enter</kbd> Add and Next
                  <span>·</span> <kbd className="product-search-page-btn" style={{ padding: '2px 6px' }}>F10</kbd> Close
                  <span>·</span> <kbd className="product-search-page-btn" style={{ padding: '2px 6px' }}>Esc</kbd> Close
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setShowAddProductPopup(false)} className="product-search-btn product-search-btn-cancel">
                    {t('common.cancel') || 'Cancel'}
                  </button>
                  <button type="submit" className="product-search-btn product-search-btn-add">
                    Add and Next (Enter)
                  </button>
                  <button type="button" onClick={() => handleAddProductPopupSubmit(null, true)} className="product-search-btn product-search-btn-add" style={{ background: 'var(--success)' }}>
                    Add and Close (F10)
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ManagerAuthorizationModal
        isOpen={showManagerAuthModal}
        onClose={() => { setShowManagerAuthModal(false); setPendingWarehouseChange(null); }}
        onAuthorized={handleManagerAuthSuccess}
        title={t('rbac.authorizationRequired')}
        message={t('rbac.managerAuthMessage')}
      />

      {showReceipt && receiptData && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div
            ref={receiptModalRef}
            className="receipt-modal"
            role="dialog"
            tabIndex={0}
            style={{ backgroundColor: 'var(--bg-card)', padding: '20px', borderRadius: '8px', maxWidth: '420px', width: '90%', maxHeight: '90vh', overflowY: 'auto', outline: 'none' }}
            onClick={e => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                receiptPrintRef.current?.print();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                handleReceiptPrintComplete();
              }
            }}
          >
            <ReceiptPrinter ref={receiptPrintRef} saleData={receiptData} businessInfo={businessInfo} currency={settings.currency} onAfterPrint={handleReceiptPrintComplete} />
            <button onClick={() => handleReceiptPrintComplete()} style={{ width: '100%', padding: '8px', marginTop: '10px' }}>{t('common.close') || 'Close'} (Esc)</button>
          </div>
        </div>
      )}

      {/* Help Demo Modal */}
      {isHelpDemoOpen && (
        <HelpDemoModal isOpen={isHelpDemoOpen} onClose={() => setIsHelpDemoOpen(false)} />
      )}



      {/* Return Reason Modal - F10 = Process Return, Esc = Cancel */}
      {showReturnReasonModal && createPortal(
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="return-reason-title"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(0,0,0,0.5)',
            zIndex: 99999,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !returnSubmitLoading) {
              setShowReturnReasonModal(false);
              setReturnReason('');
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !returnSubmitLoading) {
              e.preventDefault();
              setShowReturnReasonModal(false);
              setReturnReason('');
            }
          }}
          tabIndex={-1}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: 'var(--bg-card)',
              padding: '24px',
              borderRadius: '8px',
              maxWidth: '500px',
              width: '90%',
              boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
            }}
          >
            <h3 id="return-reason-title" style={{ marginBottom: '8px', fontSize: '18px' }}>
              {t('sales.returnReason') || 'Return Reason'}
            </h3>
            <p style={{ marginBottom: '8px', fontSize: '13px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span>
                <kbd style={{ padding: '3px 8px', background: 'var(--secondary)', color: 'var(--text-main)', border: '1px solid var(--border-light)', borderRadius: '4px', fontWeight: 600, fontSize: '12px' }}>F10</kbd>
                <span style={{ marginLeft: '4px' }}>{t('sales.processReturn') || 'Process Return'}</span>
              </span>
              <span style={{ color: 'var(--text-muted)' }}>|</span>
              <span>
                <kbd style={{ padding: '3px 8px', background: 'var(--secondary)', color: 'var(--text-main)', border: '1px solid var(--border-light)', borderRadius: '4px', fontWeight: 600, fontSize: '12px' }}>Esc</kbd>
                <span style={{ marginLeft: '4px' }}>{t('common.cancel') || 'Cancel'}</span>
              </span>
            </p>
            <p style={{ marginBottom: '12px', fontSize: '14px', color: 'var(--text-muted)' }}>
              {t('sales.returnReasonPrompt') || 'Please provide a reason for this return:'}
            </p>
            <textarea
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.ctrlKey && returnReason.trim() && !returnSubmitLoading) {
                  e.preventDefault();
                  document.getElementById('return-submit-btn')?.click();
                } else if (e.key === 'Escape' && !returnSubmitLoading) {
                  e.preventDefault();
                  setShowReturnReasonModal(false);
                  setReturnReason('');
                }
              }}
              placeholder={t('sales.returnReasonPlaceholder') || 'e.g., Item damaged, Wrong product, Customer request...'}
              style={{ width: '100%', minHeight: '100px', padding: '12px', border: '1px solid var(--border-light)', borderRadius: '4px', fontSize: '14px', marginBottom: '16px', boxSizing: 'border-box', background: 'var(--bg-card)', color: 'var(--text-main)' }}
              autoFocus
              disabled={returnSubmitLoading}
            />
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  if (returnSubmitLoading) return;
                  setShowReturnReasonModal(false);
                  setReturnReason('');
                }}
                disabled={returnSubmitLoading}
                style={{ padding: '10px 20px', backgroundColor: 'var(--secondary)', color: 'var(--text-main)', border: 'none', borderRadius: '4px', cursor: returnSubmitLoading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <span>{t('common.cancel') || 'Cancel'}</span>
                <kbd style={{ fontSize: 10, padding: '2px 5px', opacity: 0.9, border: '1px solid var(--border-light)', borderRadius: 3, background: 'var(--secondary)', color: 'var(--text-main)' }}>Esc</kbd>
              </button>
              <button
                id="return-submit-btn"
                type="button"
                onClick={async () => {
                  if (!returnReason.trim() || returnSubmitLoading) return;
                  setReturnSubmitLoading(true);
                  try {
                    const saleResult = await completeSale(paymentMethod, {
                      type: 'return',
                      notes: returnReason.trim() || (t('sales.noReasonProvided') || 'No reason provided'),
                    });
                    if (saleResult) {
                      setShowReturnReasonModal(false);
                      setReturnReason('');
                      setReceiptData(saleResult);
                      setShowReceipt(true);
                      setIsReceiptPrinting(true);
                      setIsReturnMode(false);
                      requestAnimationFrame(() => {
                        setTimeout(() => {
                          try {
                            receiptPrintRef.current?.print();
                          } catch (err) {
                            console.warn('Return receipt print failed:', err);
                          }
                        }, 150);
                      });
                    }
                  } catch (error) {
                    console.error('Error processing return:', error);
                    alert(t('sales.returnError') || 'Error processing return. Please try again.');
                  } finally {
                    setReturnSubmitLoading(false);
                  }
                }}
                disabled={!returnReason.trim() || returnSubmitLoading}
                style={{
                  padding: '10px 20px',
                  backgroundColor: returnReason.trim() && !returnSubmitLoading ? 'var(--danger)' : 'var(--text-muted)',
                  color: 'var(--text-inverse)',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: returnReason.trim() && !returnSubmitLoading ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span>{returnSubmitLoading ? (t('sales.processing') || 'Processing...') : (t('sales.processReturn') || 'Process Return')}</span>
                {!returnSubmitLoading && <kbd style={{ fontSize: 10, padding: '2px 5px', opacity: 0.95, border: '1px solid rgba(255,255,255,0.6)', borderRadius: 3, background: 'rgba(255,255,255,0.2)' }}>F10</kbd>}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Payment Modal */}
      <PaymentModal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        onConfirm={handlePaymentConfirm}
        totalAmount={netTotal}
        currency={settings.currency || 'USD'}
        paymentMethod={paymentMethod}
        initialNextServiceKm={computedNextServiceKm}
        initialNextServiceDate={computedNextServiceDate}
      />
      {/* Sales Transaction History Modal */}
      {isHistoryOpen && (
        <SalesTransactionHistory
          isOpen={isHistoryOpen}
          onClose={() => setIsHistoryOpen(false)}
          onEditSale={handleEditSale}
        />
      )}
      {isPaymentMethodOpen && (
        <PaymentMethodModal
          isOpen={isPaymentMethodOpen}
          onClose={() => setIsPaymentMethodOpen(false)}
          onSelect={(m) => setPaymentMethod(m)}
          onConfirm={() => handleCompleteSale()}
          current={paymentMethod}
        />
      )}
      {isWarehouseModalOpen && warehouses.length > 0 && (
        <WarehouseSelectionModal
          isOpen={isWarehouseModalOpen}
          onClose={() => setIsWarehouseModalOpen(false)}
          onSelect={(id) => handleWarehouseChange(id)}
          warehouses={warehouses}
          current={selectedWarehouseId}
        />
      )}
    </div>
  );
};

export default SalesScreen;
