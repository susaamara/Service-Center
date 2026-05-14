import React, { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import EnhancedGRNManagement from './EnhancedGRNManagement';
import GRNAddScreen from './GRNAddScreen';
import Stock1Screen from './Stock1Screen';
import { useTranslation } from 'react-i18next';
import { getPOSKeyboardHandler } from '../utils/keyboardHandler';
import { useSettings } from '../context/SettingsContext';

const GRN_TABS = [
  { id: 'grn_list', labelKey: 'grn.grnData', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
  { id: 'grn_add', labelKey: 'grn.addGRN', icon: 'M12 6v6m0 0v6m0-6h6m-6 0H6' },
  { id: 'suppliers', labelKey: 'suppliers.title', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z' },
  { id: 'warehouses', labelKey: 'warehouse.warehouses', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
  { id: 'stock', labelKey: 'stock.title', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
  { id: 'transfers', labelKey: 'warehouse.transferStock', icon: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4' }
];

const STOCK_TABS = [
  { id: 'overview', labelKey: 'stock.overview', icon: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z' },
  { id: 'inventory', labelKey: 'stock.inventoryLevels', icon: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z' },
  { id: 'low-stock', labelKey: 'stock.lowStockAlerts', icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z' },
  { id: 'adjustments', labelKey: 'stock.adjustments', icon: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15' }
];

const StockManagementScreen = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useSettings();
  const tabFromUrl = searchParams.get('tab');

  const enabledClientModules = useMemo(
    () => (Array.isArray(settings?.enabledClientModules) ? settings.enabledClientModules : []),
    [settings?.enabledClientModules]
  );
  const purchaseEnabled = enabledClientModules.includes('purchase');
  const inventoryEnabled = enabledClientModules.includes('inventory');

  const visibleTabs = useMemo(() => {
    const tabs = [];
    if (purchaseEnabled) tabs.push(...GRN_TABS);
    if (inventoryEnabled) tabs.push(...STOCK_TABS);
    // Safety fallback: never render empty tab bar
    return tabs.length ? tabs : GRN_TABS;
  }, [purchaseEnabled, inventoryEnabled]);

  const visibleTabIds = useMemo(() => visibleTabs.map((t0) => t0.id), [visibleTabs]);
  const defaultTabId = visibleTabIds.includes('grn_list') ? 'grn_list' : (visibleTabIds[0] || 'grn_list');

  const [activeTab, setActiveTab] = useState(() => (
    tabFromUrl && visibleTabIds.includes(tabFromUrl) ? tabFromUrl : defaultTabId
  ));

  const keyboardHandler = getPOSKeyboardHandler();

  useEffect(() => {
    if (tabFromUrl && visibleTabIds.includes(tabFromUrl)) {
      setActiveTab(tabFromUrl);
      return;
    }
    // If current tab is no longer visible (module disabled), fallback
    if (!visibleTabIds.includes(activeTab)) {
      setActiveTab(defaultTabId);
      setSearchParams(defaultTabId === 'grn_list' ? {} : { tab: defaultTabId }, { replace: true });
    }
  }, [tabFromUrl, visibleTabIds, activeTab, defaultTabId, setSearchParams]);

  const setTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'grn_list' ? {} : { tab: tabId }, { replace: true });
  };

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

  const isGRNTab = GRN_TABS.some(tab => tab.id === activeTab);
  const isStockTab = STOCK_TABS.some(tab => tab.id === activeTab);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', overflow: 'hidden' }}>
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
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

        <div style={{ flex: 1, overflowY: 'auto', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {activeTab === 'grn_add' && (
            <GRNAddScreen />
          )}
          {isGRNTab && activeTab !== 'grn_add' && (
            <EnhancedGRNManagement embedMode activeTab={activeTab} />
          )}
          {isStockTab && (
            <Stock1Screen embedMode activeTab={activeTab} />
          )}
        </div>
      </div>
    </div>
  );
};

export default StockManagementScreen;
