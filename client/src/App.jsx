import React from 'react';
import { useAuth } from './context/AuthContext';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { SalesProvider, useSalesState } from './context/SalesContext';
import { SettingsProvider, useSettings } from './context/SettingsContext';
import { ThemeProvider } from './context/ThemeContext';
import { useTranslation } from 'react-i18next';
import './i18n'; // Initialize i18n
import ProductManagement from './components/ProductManagement';
import TestScreen from './components/TestScreen';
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
import { getEnabledClientModules } from './modules/moduleRegistry';
import SuperAdminScreen from './components/SuperAdminScreen';

function AppContent() {
  const { currentUser, logout, isAuthenticated, canAccessSettings, canAccessAdmin, isSuperAdmin } = useAuth();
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
  const enabledModules = React.useMemo(() => {
    const list = Array.isArray(settings?.enabledClientModules) ? settings.enabledClientModules : undefined;
    return getEnabledClientModules(list);
  }, [settings?.enabledClientModules]);

  const navItems = React.useMemo(() => {
    const moduleNav = enabledModules.flatMap((m) => (m.getNavItems ? m.getNavItems(t) : []));
    // Core (always-on) navigation entry: Products
    const enabledClientModules = Array.isArray(settings?.enabledClientModules) ? settings.enabledClientModules : [];
    const productProEnabled = enabledClientModules.includes('productPro');
    const roleLower = (currentUser?.role || '').toLowerCase();
    const isAdminLike = roleLower === 'admin' || roleLower === 'superadmin';
    const canUserSeeDummy = currentUser?.privileges?.productPro?.dummyProducts === true || isSuperAdmin || isAdminLike || roleLower === 'manager';
    const canUserSeeBulkAdd = currentUser?.privileges?.productPro?.bulkAdd === true || isSuperAdmin || isAdminLike || roleLower === 'manager';

    const coreNav = [
      {
        path: '/products',
        label: t('navigation.productManagement'),
        shortcut: 'K',
        matchPaths: ['/products', '/categories'],
        iconColor: '#2563eb',
        icon: <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>,
        children: [
          { path: '/products', label: t('products.tabProducts') || 'Products', shortcut: '1' },
          ...(productProEnabled && canUserSeeDummy
            ? [{ path: '/products?tab=dummyProducts', label: t('dummyProducts.tab') || 'Non-Inventory Products', shortcut: '2' }]
            : []),
          ...(productProEnabled && canUserSeeBulkAdd
            ? [{ path: '/products?tab=bulkAdd', label: t('bulkAdd.tab') || 'Bulk Add', shortcut: productProEnabled && canUserSeeDummy ? '3' : '2' }]
            : []),
        ],
      },
    ];
    const combined = [...moduleNav, ...coreNav];
    // Super Admin: add into Settings submenu (not a main menu item)
    if (isSuperAdmin) {
      const settingsItem = combined.find((x) => x && x.path === '/settings');
      if (settingsItem) {
        if (!Array.isArray(settingsItem.children)) settingsItem.children = [];
        const already = settingsItem.children.some((c) => c?.path === '/super-admin');
        if (!already) {
          settingsItem.children.push({
            path: '/super-admin',
            label: 'Super Admin',
            shortcut: '0',
          });
        }
        if (!Array.isArray(settingsItem.matchPaths)) settingsItem.matchPaths = ['/settings'];
        if (!settingsItem.matchPaths.includes('/super-admin')) settingsItem.matchPaths.push('/super-admin');
      }
    }
    const order = ['/sales', '/products', '/transaction-report', '/dashboard', '/stock-management', '/masters', '/settings', '/backup'];
    const idxOf = (p) => {
      const i = order.indexOf(p);
      return i === -1 ? 999 : i;
    };
    return combined.slice().sort((a, b) => idxOf(a.path) - idxOf(b.path));
  }, [enabledModules, t, isSuperAdmin, settings?.enabledClientModules, currentUser?.role, currentUser?.privileges?.productPro?.dummyProducts, currentUser?.privileges?.productPro?.bulkAdd]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="App app-layout">
          <Sidebar storeName={storeName} navItems={navItems} currentUser={currentUser} onLogout={logout} />
          <div className="app-main">
        <div className="app-content">
          <Routes>
            {enabledModules.flatMap((m) => (m.getRoutes ? m.getRoutes() : [])).map((r) => {
              if (r.navigateTo) {
                return <Route key={r.path} path={r.path} element={<Navigate to={r.navigateTo} replace />} />;
              }
              if (r.path === '/' && r.navigateTo) {
                return <Route key={r.path} path="/" element={<Navigate to={r.navigateTo} replace />} />;
              }
              return <Route key={r.path} path={r.path} element={r.element} />;
            })}
            <Route path="/products" element={<ErrorBoundary><ProductCategoryScreen /></ErrorBoundary>} />
            <Route path="/categories" element={<ErrorBoundary><ProductCategoryScreen /></ErrorBoundary>} />
            <Route path="/super-admin" element={<ErrorBoundary><SuperAdminScreen /></ErrorBoundary>} />
            <Route path="/test" element={<TestScreen />} />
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
