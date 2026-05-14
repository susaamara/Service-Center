import React from 'react';
import MastersScreen from '../../components/MastersScreen';
import SettingsScreen from '../../components/SettingsScreen';

const UsersCustomersModule = {
  id: 'usersCustomers',
  getNavItems: (t) => ([
    {
      path: '/settings',
      label: t('navigation.settings'),
      shortcut: 'E',
      matchPaths: ['/settings', '/users'],
      iconColor: '#64748b',
      icon: (
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
      children: [
        { path: '/settings', label: t('navigation.settings') || 'Settings', shortcut: '1' },
        { path: '/settings?tab=users', label: t('navigation.userManagement') || 'User Management', shortcut: '2' },
      ],
    },
    {
      path: '/masters',
      label: t('navigation.masters') || 'Masters',
      shortcut: 'M',
      matchPaths: ['/masters'],
      iconColor: '#0ea5e9',
      icon: (
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      ),
      children: [
        { path: '/masters', label: t('navigation.masters') || 'Masters', shortcut: '1' },
        { path: '/masters?tab=category', label: t('categories.title') || 'Category', shortcut: '2' },
        { path: '/masters?tab=paymentMethods', label: t('sales.paymentMethod') || 'Payment Method', shortcut: '3' },
        { path: '/masters?tab=units', label: t('products.unit') || 'Unit', shortcut: '4' },
        { path: '/masters?tab=vehicleTypes', label: t('settings.vehicleTypes') || 'Vehicle Types', shortcut: '5' },
      ],
    },
  ]),
  getRoutes: () => ([
    { path: '/masters', element: <MastersScreen /> },
    { path: '/settings', element: <SettingsScreen /> },
    { path: '/users', navigateTo: '/settings?tab=users' },
  ]),
};

export default UsersCustomersModule;

