import React from 'react';
import SalesScreen from '../../components/SalesScreen';

const SalesModule = {
  id: 'sales',
  getNavItems: (t) => ([
    {
      path: '/sales',
      label: t('navigation.sales'),
      shortcut: 'J',
      matchPaths: ['/sales'],
      iconColor: '#059669',
      icon: (
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
        </svg>
      ),
      children: [
        { path: '/sales', label: t('navigation.salesPOS'), shortcut: '1' },
      ],
    },
  ]),
  getRoutes: () => ([
    { path: '/', element: <SalesScreen />, navigateTo: '/sales' },
    { path: '/sales', element: <SalesScreen /> },
    { path: '/sales-test', navigateTo: '/sales' },
  ]),
};

export default SalesModule;

