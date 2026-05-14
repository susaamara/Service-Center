import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../context/SettingsContext';
import CustomerManagement from './CustomerManagement';
import VehicleTypeManagement from './VehicleTypeManagement';
import CategoryManagement from './CategoryManagement';
import PaymentMethodManagement from './PaymentMethodManagement';
import SalesTypeManagement from './SalesTypeManagement';
import UnitsManagement from './UnitsManagement';

const MASTERS_TAB_IDS = ['customers', 'vehicleTypes', 'category', 'paymentMethods', 'salesTypes', 'units'];

export default function MastersScreen() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { settings } = useSettings();
  const tabFromUrl = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(() =>
    tabFromUrl && MASTERS_TAB_IDS.includes(tabFromUrl) ? tabFromUrl : 'customers'
  );

  useEffect(() => {
    if (tabFromUrl && MASTERS_TAB_IDS.includes(tabFromUrl)) setActiveTab(tabFromUrl);
  }, [tabFromUrl]);

  const setTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'customers' ? {} : { tab: tabId }, { replace: true });
  };

  const tabs = useMemo(() => ([
    { id: 'customers', label: t('navigation.customers') || 'Customers' },
    { id: 'vehicleTypes', label: (typeof (settings?.uiLabels?.vehicleTypesTitle) === 'string' && settings.uiLabels.vehicleTypesTitle.trim()) ? settings.uiLabels.vehicleTypesTitle : (t('settings.vehicleTypes') || 'Vehicle Types') },
    { id: 'category', label: t('categories.title') || 'Category' },
    { id: 'paymentMethods', label: t('sales.paymentMethod') || 'Payment Method' },
    { id: 'salesTypes', label: t('masters.salesType') || 'Sales type' },
    { id: 'units', label: t('products.unit') || 'Unit' },
  ]), [t, settings?.uiLabels?.vehicleTypesTitle]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', backgroundColor: 'var(--bg-main)', overflow: 'hidden' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
        <div className="top-tab-bar-wrap">
          <div style={{ padding: '0.5rem 2rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.95rem', fontWeight: 800 }}>{t('navigation.masters') || 'Masters'}</span>
            <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              {t('masters.subtitle') || 'Manage master data'}
            </span>
          </div>
          <div className="top-tab-bar">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTab(tab.id)}
                className={activeTab === tab.id ? 'active' : ''}
                title={tab.label}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '2rem', minHeight: 0 }}>
          <div style={{ maxWidth: activeTab === 'customers' ? '100%' : '1100px' }}>
            {activeTab === 'customers' && <CustomerManagement />}
            {activeTab === 'vehicleTypes' && <VehicleTypeManagement />}
            {activeTab === 'category' && <CategoryManagement />}
            {activeTab === 'paymentMethods' && <PaymentMethodManagement />}
            {activeTab === 'salesTypes' && <SalesTypeManagement />}
            {activeTab === 'units' && <UnitsManagement />}
          </div>
        </div>
      </div>
    </div>
  );
}

