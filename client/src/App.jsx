import React from 'react';
import { useAuth } from './context/AuthContext';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { SalesProvider, useSalesState } from './context/SalesContext';
import { SettingsProvider, useSettings } from './context/SettingsContext';
import { ThemeProvider } from './context/ThemeContext';
import { useTranslation } from 'react-i18next';
import './i18n'; // Initialize i18n
import SalesScreen from './components/SalesScreen';
import QuotationsScreen from './components/QuotationsScreen';
import ProductManagement from './components/ProductManagement';
import TestScreen from './components/TestScreen';
import StockManagementScreen from './components/StockManagementScreen';
import Dashboard from './components/ABCDashboard';
import TransactionReportScreen from './components/TransactionReportScreen';
import SettingsScreen from './components/SettingsScreen';
import MastersScreen from './components/MastersScreen';
import UserManagement from './components/UserManagement';
import ProductCategoryScreen from './components/ProductCategoryScreen';
import ErrorBoundary from './components/common/ErrorBoundary';
import LoginScreen from './components/LoginScreen';
import Sidebar from './components/Sidebar';
import ProductSearchModal from './components/ProductSearchModal';
import QuickProductModal from './components/QuickProductModal';
import './App.css';
import { registerPOSShortcuts, getPOSKeyboardHandler, initPOSKeyboardHandler } from './utils/keyboardHandler';
import { useGlobalBarcodeListener } from './hooks/useGlobalBarcodeListener';

function AppContent() {
  const { currentUser, logout, isAuthenticated, canAccessSettings, canAccessAdmin } = useAuth();
  const { addProduct, mode, setMode } = useSalesState();
  const { settings } = useSettings();
  const { t, i18n } = useTranslation();
  const [isSearchModalOpen, setIsSearchModalOpen] = React.useState(false);
  const [isQuickProductModalOpen, setIsQuickProductModalOpen] = React.useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Global barcode listener: rapid key sequence → navigate to Sales and pass barcode
  useGlobalBarcodeListener(isAuthenticated ? navigate : null);

  // Initialize keyboard shortcuts and global event listeners
  React.useEffect(() => {
    if (isAuthenticated) {
      initPOSKeyboardHandler();
    }
  }, [isAuthenticated]);

  // Listen for global events dispatched from SalesScreen buttons
  React.useEffect(() => {
    const openSearch = () => setIsSearchModalOpen(true);
    const openQuick = () => setIsQuickProductModalOpen(true);
    window.addEventListener('pos-open-search-modal', openSearch);
    window.addEventListener('pos-open-quick-product-modal', openQuick);
    return () => {
      window.removeEventListener('pos-open-search-modal', openSearch);
      window.removeEventListener('pos-open-quick-product-modal', openQuick);
    };
  }, []);

  // Register F2 shortcut (search) globally
  React.useEffect(() => {
    if (!isAuthenticated) return;
    const handler = getPOSKeyboardHandler();
    // Clear any previous to avoid duplicates
    handler.unregisterKey('F2');
    registerPOSShortcuts({
      searchProduct: () => {
        // Avoid opening if a modal is already open
        const isModalOpen = document.querySelector('.modal-overlay');
        if (!isModalOpen) setIsSearchModalOpen(true);
      },
    });
    return () => {
      handler.unregisterKey('F2');
    };
  }, [isAuthenticated]);

  // Standardized global shortcuts: F8 (Add New), F10 (Save), Esc (Cancel) - exclude Sales screen
  React.useEffect(() => {
    if (!isAuthenticated) return;
    const handler = getPOSKeyboardHandler();
    // Always clear before re-register based on route
    handler.unregisterKey('F8');
    handler.unregisterKey('F10');
    handler.unregisterKey('Escape');

    const isSalesOrQuotations = location.pathname === '/sales' || location.pathname === '/quotations';
    if (isSalesOrQuotations) {
      return;
    }

    const findVisible = (selector, root = document) => {
      const nodes = Array.from(root.querySelectorAll(selector));
      return nodes.find(el => el.offsetParent !== null);
    };

    // F8: Add New (only when no modal open)
    handler.registerKey('F8', () => {
      const modalOpen = document.querySelector('.modal-overlay');
      if (modalOpen) return;
      const btn = findVisible('[data-pos-action="add-new"]') || null;
      if (btn) btn.click();
      // Product screen fallback: open Quick Product if button not found
      if (!btn && location.pathname.includes('products')) {
        setIsQuickProductModalOpen(true);
      }
    }, { description: 'Add New' });

    // F10: Save inside modal
    handler.registerKey('F10', () => {
      const overlay = document.querySelector('.modal-overlay');
      const modal = overlay?.querySelector('.modal-container') || document.querySelector('.modal-container');
      const saveBtn = modal ? findVisible('[data-pos-action="save"]', modal) : null;
      if (saveBtn) saveBtn.click();
    }, { description: 'Save/Submit' });

    // Esc: Cancel/Close
    handler.registerKey('Escape', () => {
      const overlay = document.querySelector('.modal-overlay');
      const modal = overlay?.querySelector('.modal-container') || document.querySelector('.modal-container');
      const cancelBtn = modal ? findVisible('[data-pos-action="cancel"]', modal) : null;
      if (cancelBtn) {
        cancelBtn.click();
      } else if (overlay) {
        // Fallback: click overlay to close if supported
        overlay.click();
      }
    }, { description: 'Close/Cancel' });

    return () => {
      handler.unregisterKey('F8');
      handler.unregisterKey('F10');
      handler.unregisterKey('Escape');
    };
  }, [isAuthenticated, location.pathname]);

  // Alt+Q: Focus global search bar (use event.code so works in Sinhala/other layouts)
  React.useEffect(() => {
    if (!isAuthenticated) return;
    const handleAltQ = (e) => {
      if (e.altKey && e.code === 'KeyQ') {
        const target = e.target;
        if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT' || target?.isContentEditable) return;
        e.preventDefault();
        const searchInput = document.querySelector('.global-search-input');
        if (searchInput) {
          searchInput.focus();
          searchInput.select?.();
        }
      }
    };
    window.addEventListener('keydown', handleAltQ, { capture: true });
    return () => window.removeEventListener('keydown', handleAltQ, { capture: true });
  }, [isAuthenticated]);

  // Alt+Letter shortcuts for main tabs (J,K,U,I,O,E) - use event.code for layout-independent (Sinhala/English)
  React.useEffect(() => {
    if (!isAuthenticated) return;
    const altLetterRoutes = { KeyJ: '/sales', KeyK: '/products', KeyU: '/stock-management', KeyI: '/dashboard', KeyO: '/transaction-report', KeyE: '/settings', KeyM: '/masters' };
    const handleAltLetter = (e) => {
      if (!e.altKey || !e.code) return;
      const path = altLetterRoutes[e.code];
      if (!path) return;
      const target = e.target;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT' || target?.isContentEditable) return;
      e.preventDefault();
      if (location.pathname !== path) navigate(path);
    };
    window.addEventListener('keydown', handleAltLetter, { capture: true });
    return () => window.removeEventListener('keydown', handleAltLetter, { capture: true });
  }, [isAuthenticated, navigate, location.pathname]);

  // Ctrl+Shift+T = Settings > System Test (use event.code for layout-independent)
  React.useEffect(() => {
    if (!isAuthenticated) return;
    const handleNavShortcut = (e) => {
      if (!e.ctrlKey || !e.shiftKey || e.code !== 'KeyT') return;
      const target = e.target;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT' || target?.isContentEditable) return;
      e.preventDefault();
      navigate('/settings?tab=systemTest');
    };
    window.addEventListener('keydown', handleNavShortcut, { capture: true });
    return () => window.removeEventListener('keydown', handleNavShortcut, { capture: true });
  }, [isAuthenticated, navigate]);

  const handleAddProduct = (product, quantity) => {
    const productToAdd = {
      ...product,
      price: product.sellingPrice || product.price,
    };
    addProduct(productToAdd, quantity);
    setIsQuickProductModalOpen(false);
  };

  const handleAddProductFromSearch = (product, quantity) => {
    const productToAdd = {
      ...product,
      price: product.sellingPrice || product.price,
    };
    addProduct(productToAdd, quantity);
  };

  // Theme is applied by ThemeContext (light/dark/system + localStorage)

  // Sync language with settings
  React.useEffect(() => {
    if (settings.language && i18n.language !== settings.language) {
      i18n.changeLanguage(settings.language);
    }
  }, [settings.language, i18n]);

  const storeName = settings?.storeName || 'POS';
  const navItems = React.useMemo(() => [
    {
      path: '/sales',
      label: t('navigation.sales'),
      shortcut: 'J',
      matchPaths: ['/sales'],
      iconColor: '#059669',
      icon: <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>,
      children: [
        { path: '/sales', label: t('navigation.salesPOS'), shortcut: '1' },
      ],
    },
    {
      path: '/products',
      label: t('navigation.productManagement'),
      shortcut: 'K',
      matchPaths: ['/products', '/categories'],
      iconColor: '#2563eb',
      icon: <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>,
      children: [
        { path: '/products', label: t('products.tabProducts') || 'Products', shortcut: '1' },
        { path: '/products?tab=dummyProducts', label: t('dummyProducts.tab') || 'Non-Inventory Products', shortcut: '2' },
        { path: '/products?tab=bulkAdd', label: t('bulkAdd.tab') || 'Bulk Add', shortcut: '3' },
        { path: '/products?tab=category', label: t('categories.tabCategories') || 'Categories', shortcut: '4' },
        { path: '/products?tab=units', label: t('products.unit') || 'Unit', shortcut: '5' },
        { path: '/products?tab=paymentMethods', label: t('sales.paymentMethod') || 'Payment Method', shortcut: '6' },
      ],
    },
    {
      path: '/stock-management',
      label: t('navigation.stockManagement'),
      shortcut: 'U',
      matchPaths: ['/stock-management', '/grn-management', '/stock-1', '/warehouse-management'],
      iconColor: '#d97706',
      icon: <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>,
      children: [
        { path: '/stock-management?tab=grn_list', label: t('grn.grnData') || 'GRN', shortcut: '1' },
        { path: '/stock-management?tab=grn_add', label: t('grn.addGRN') || 'Add GRN', shortcut: '2' },
        { path: '/stock-management?tab=suppliers', label: t('suppliers.title') || 'Suppliers', shortcut: '3' },
        { path: '/stock-management?tab=warehouses', label: t('warehouse.warehouses') || 'Warehouses', shortcut: '4' },
        { path: '/stock-management?tab=stock', label: t('stock.title') || 'Stock', shortcut: '5' },
        { path: '/stock-management?tab=transfers', label: t('warehouse.transferStock') || 'Transfer stock', shortcut: '6' },
        { path: '/stock-management?tab=overview', label: t('stock.overview') || 'Overview', shortcut: '7' },
        { path: '/stock-management?tab=inventory', label: t('stock.inventoryLevels') || 'Inventory', shortcut: '8' },
        { path: '/stock-management?tab=low-stock', label: t('stock.lowStockAlerts') || 'Low stock', shortcut: '9' },
        { path: '/stock-management?tab=adjustments', label: t('stock.adjustments') || 'Adjustments' },
      ],
    },
    {
      path: '/dashboard',
      label: t('navigation.dashboard'),
      shortcut: 'I',
      matchPaths: ['/dashboard'],
      iconColor: '#7c3aed',
      icon: <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" /></svg>,
      children: [
        { path: '/dashboard?tab=overview', label: t('dashboard.overview') || 'Overview', shortcut: '1' },
        { path: '/dashboard?tab=sales', label: t('dashboard.salesAnalytics') || 'Sales analytics', shortcut: '2' },
      ],
    },
    { path: '/transaction-report', label: t('navigation.transactionReport'), shortcut: 'O', matchPaths: ['/transaction-report'], iconColor: '#0d9488', icon: <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg> },
    {
      path: '/masters',
      label: t('navigation.masters') || 'Masters',
      shortcut: 'M',
      matchPaths: ['/masters'],
      iconColor: '#0891b2',
      icon: <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" /></svg>,
      children: [
        { path: '/masters', label: t('navigation.customers') || 'Customers', shortcut: '1' },
        { path: '/masters?tab=vehicleTypes', label: t('settings.vehicleTypes') || 'Vehicle Types', shortcut: '2' },
        { path: '/masters?tab=category', label: t('categories.title') || 'Category', shortcut: '3' },
        { path: '/masters?tab=paymentMethods', label: t('sales.paymentMethod') || 'Payment Method', shortcut: '4' },
        { path: '/masters?tab=units', label: t('products.unit') || 'Unit', shortcut: '5' },
      ],
    },
    {
      path: '/settings',
      label: t('navigation.settings'),
      shortcut: 'E',
      matchPaths: ['/settings', '/users'],
      iconColor: '#64748b',
      icon: <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
      children: [
        { path: '/settings?tab=backup', label: t('navigation.backup') || 'Backup', shortcut: '1' },
        { path: '/settings?tab=store', label: t('navigation.storeProfile') || 'Store profile', shortcut: '2' },
        { path: '/settings?tab=finance', label: t('navigation.financials') || 'Financials', shortcut: '3' },
        { path: '/settings?tab=language', label: t('navigation.languageLocalization') || 'Language & Localization', shortcut: '4' },
        { path: '/settings?tab=users', label: t('navigation.userManagement') || 'User Management', shortcut: '5' },
        { path: '/settings?tab=system', label: t('navigation.systemUI') || 'System & UI', shortcut: '6' },
        { path: '/settings?tab=systemTest', label: t('navigation.systemTest') || 'System Test', shortcut: '7' },
      ],
    },
  ], [t]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="App app-layout">
          <Sidebar storeName={storeName} navItems={navItems} currentUser={currentUser} onLogout={logout} />
          <div className="app-main">
        <div className="app-content">
          <Routes>
            <Route path="/" element={<Navigate to="/sales" replace />} />
            <Route path="/sales" element={<SalesScreen />} />
            <Route path="/quotations" element={<QuotationsScreen />} />
            <Route path="/sales-test" element={<Navigate to="/sales" replace />} />
            <Route path="/products" element={<ErrorBoundary><ProductCategoryScreen /></ErrorBoundary>} />
            <Route path="/categories" element={<ErrorBoundary><ProductCategoryScreen /></ErrorBoundary>} />
            <Route path="/test" element={<TestScreen />} />
            <Route path="/stock-management" element={<StockManagementScreen />} />
            <Route path="/grn-management" element={<Navigate to="/stock-management" replace />} />
            <Route path="/warehouse-management" element={<Navigate to="/stock-management" replace />} />
            <Route path="/stock-1" element={<Navigate to="/stock-management" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/transaction-report" element={<TransactionReportScreen />} />
            <Route path="/masters" element={<MastersScreen />} />
            <Route path="/settings" element={<SettingsScreen />} />
            <Route path="/users" element={<Navigate to="/settings?tab=users" replace />} />
          </Routes>
        </div>

            <footer className="app-footer" style={{ textAlign: 'center', padding: '10px 16px', fontSize: '12px', color: 'var(--text-muted)', borderTop: '1px solid var(--border-light)', backgroundColor: 'var(--bg-card)' }}>
              © {new Date().getFullYear()} Softimage
            </footer>
          </div>

        {/* Global Modals */}
        {isSearchModalOpen && (
          <ProductSearchModal
            isOpen={isSearchModalOpen}
            onClose={() => setIsSearchModalOpen(false)}
            onAddProduct={handleAddProductFromSearch}
            quantity={1}
          />
        )}

        {isQuickProductModalOpen && (
          <QuickProductModal
            isOpen={isQuickProductModalOpen}
            onClose={() => setIsQuickProductModalOpen(false)}
            onAddProduct={handleAddProduct}
            quantity={1}
          />
        )}
      </div>
  );
}

function App() {
  return (
    <Router>
      <SettingsProvider>
        <ThemeProvider>
          <SalesProvider>
            <Routes>
              <Route path="/login" element={<LoginScreen />} />
              <Route path="/*" element={<AppContent />} />
            </Routes>
          </SalesProvider>
        </ThemeProvider>
      </SettingsProvider>
    </Router>
  );
}

export default App;
