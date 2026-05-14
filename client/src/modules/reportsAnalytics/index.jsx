import React from 'react';
import Dashboard from '../../components/ABCDashboard';
import TransactionReportScreen from '../../components/TransactionReportScreen';

const ReportsAnalyticsModule = {
  id: 'reportsAnalytics',
  getNavItems: (t) => ([
    {
      path: '/transaction-report',
      label: (t('navigation.transactionReport') || 'Transaction & Report'),
      shortcut: 'O',
      matchPaths: ['/transaction-report'],
      iconColor: '#0d9488',
      icon: (
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
        </svg>
      ),
    },
    {
      path: '/dashboard',
      label: t('navigation.dashboard'),
      shortcut: 'I',
      matchPaths: ['/dashboard'],
      iconColor: '#7c3aed',
      icon: (
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
        </svg>
      ),
      children: [
        { path: '/dashboard?tab=overview', label: t('dashboard.overview') || 'Overview', shortcut: '1' },
        { path: '/dashboard?tab=sales', label: t('dashboard.salesAnalytics') || 'Sales analytics', shortcut: '2' },
      ],
    },
  ]),
  getRoutes: () => ([
    { path: '/dashboard', element: <Dashboard /> },
    { path: '/transaction-report', element: <TransactionReportScreen /> },
  ]),
};

export default ReportsAnalyticsModule;

