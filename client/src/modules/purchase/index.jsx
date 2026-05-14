import React from 'react';
import StockManagementScreen from '../../components/StockManagementScreen';

const PurchaseModule = {
  id: 'purchase',
  getNavItems: (t) => ([
    {
      path: '/stock-management',
      label: t('navigation.stockManagement'),
      shortcut: 'U',
      matchPaths: ['/stock-management', '/grn-management', '/stock-1', '/warehouse-management'],
      iconColor: '#d97706',
      icon: (
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      ),
      children: [
        { path: '/stock-management?tab=grn_list', label: t('grn.grnData') || 'GRN', shortcut: '1' },
        { path: '/stock-management?tab=grn_add', label: t('grn.addGRN') || 'Add GRN', shortcut: '2' },
        { path: '/stock-management?tab=suppliers', label: t('suppliers.title') || 'Suppliers', shortcut: '3' },
        { path: '/stock-management?tab=warehouses', label: t('warehouse.warehouses') || 'Warehouses', shortcut: '4' },
      ],
    },
  ]),
  getRoutes: () => ([
    { path: '/stock-management', element: <StockManagementScreen /> },
    { path: '/grn-management', navigateTo: '/stock-management' },
    { path: '/warehouse-management', navigateTo: '/stock-management' },
    { path: '/stock-1', navigateTo: '/stock-management' },
  ]),
};

export default PurchaseModule;

