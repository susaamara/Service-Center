import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductManagement from './ProductManagement';
import CategoryManagement from './CategoryManagement';
import UnitsManagement from './UnitsManagement';
import PaymentMethodManagement from './PaymentMethodManagement';
import DummyProductsScreen from './DummyProductsScreen';
import BulkAddProductsScreen from './BulkAddProductsScreen';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';

const TABS = [
  { id: 'products', labelKey: 'products.tabProducts', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
  { id: 'dummyProducts', labelKey: 'dummyProducts.tab', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  { id: 'bulkAdd', labelKey: 'bulkAdd.tab', icon: 'M12 6v6m0 0v6m0-6h6m-6 0H6' },
  { id: 'category', labelKey: 'categories.tabCategories', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
  { id: 'units', labelKey: 'products.unit', icon: 'M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3' },
  { id: 'paymentMethods', labelKey: 'sales.paymentMethod', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' }
];

const ProductCategoryScreen = () => {
    const { t } = useTranslation();
    const { isSuperAdmin, canAccessDummyProducts, canAccessBulkAddProducts } = useAuth();
    const { settings } = useSettings();
    const [searchParams, setSearchParams] = useSearchParams();
    const tabFromUrl = searchParams.get('tab');

    const enabledClientModules = useMemo(
        () => (Array.isArray(settings?.enabledClientModules) ? settings.enabledClientModules : []),
        [settings?.enabledClientModules]
    );
    const productProEnabled = enabledClientModules.includes('productPro');

    const visibleTabs = useMemo(() => {
        const pro = [];
        if (productProEnabled && (canAccessDummyProducts || isSuperAdmin)) pro.push('dummyProducts');
        if (productProEnabled && (canAccessBulkAddProducts || isSuperAdmin)) pro.push('bulkAdd');
        const ordered = ['products', ...pro, 'category', 'units', 'paymentMethods'];
        return TABS.filter((x) => ordered.includes(x.id)).sort((a, b) => ordered.indexOf(a.id) - ordered.indexOf(b.id));
    }, [productProEnabled, canAccessDummyProducts, canAccessBulkAddProducts, isSuperAdmin]);

    const validTabIds = useMemo(() => visibleTabs.map((x) => x.id), [visibleTabs]);
    const initialTab = tabFromUrl && validTabIds.includes(tabFromUrl) ? tabFromUrl : 'products';
    const [activeTab, setActiveTab] = useState(initialTab);

    useEffect(() => {
        const tab = searchParams.get('tab');
        if (tab && validTabIds.includes(tab)) {
            setActiveTab(tab);
        } else {
            // Block direct access to disabled Product Pro tabs
            setActiveTab('products');
            setSearchParams({}, { replace: true });
        }
    }, [searchParams, validTabIds, setSearchParams]);

    const setTab = (tabId) => {
        setActiveTab(tabId);
        setSearchParams(tabId === 'products' ? {} : { tab: tabId }, { replace: true });
    };

    useEffect(() => {
        // Ensure current tab remains valid when Product Pro is toggled
        if (!validTabIds.includes(activeTab)) {
            setTab('products');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [validTabIds.join('|')]);

    useEffect(() => {
        const handleShortcuts = (e) => {
            if (!e.altKey) return;
            const code = e.code;
            if (code && /^Digit[1-9]$/.test(code)) {
                const idx = parseInt(code.slice(-1), 10) - 1;
                if (visibleTabs[idx]) {
                    e.preventDefault();
                    setTab(visibleTabs[idx].id);
                }
            }
        };
        window.addEventListener('keydown', handleShortcuts);
        return () => window.removeEventListener('keydown', handleShortcuts);
    }, [visibleTabs]);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', backgroundColor: 'var(--bg-main)', overflow: 'hidden' }}>
            <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                <div className="top-tab-bar-wrap">
                    <div className="top-tab-bar">
                        {visibleTabs.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setTab(tab.id)}
                                className={activeTab === tab.id ? 'active' : ''}
                                title={t(tab.labelKey)}
                            >
                                {t(tab.labelKey)}
                            </button>
                        ))}
                    </div>
                </div>

                <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                    {activeTab === 'products' && <ProductManagement />}
                    {activeTab === 'dummyProducts' && <DummyProductsScreen />}
                    {activeTab === 'bulkAdd' && <BulkAddProductsScreen />}
                    {activeTab === 'category' && <CategoryManagement />}
                    {activeTab === 'units' && <UnitsManagement />}
                    {activeTab === 'paymentMethods' && <PaymentMethodManagement />}
                </div>
            </div>
        </div>
    );
};

export default ProductCategoryScreen;
