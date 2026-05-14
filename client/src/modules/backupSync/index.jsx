import React from 'react';
import BackupSyncScreen from '../../components/BackupSyncScreen';

const BackupSyncModule = {
  id: 'backupSync',
  getNavItems: (t) => ([
    {
      path: '/backup',
      label: t('navigation.backup') || 'Backup',
      shortcut: 'E',
      matchPaths: ['/backup'],
      iconColor: '#64748b',
      icon: (
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v12m0 0l-3-3m3 3l3-3M4 20h16" />
        </svg>
      ),
    },
  ]),
  getRoutes: () => ([
    { path: '/backup', element: <BackupSyncScreen /> },
  ]),
};

export default BackupSyncModule;

