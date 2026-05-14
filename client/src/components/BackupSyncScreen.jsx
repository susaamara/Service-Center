import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSettings } from '../context/SettingsContext';
import { useTranslation } from 'react-i18next';
import { getPOSKeyboardHandler, registerPOSShortcuts } from '../utils/keyboardHandler';
import { get, post, postFile } from '../utils/api';

const BACKUP_TAB_IDS = ['backup', 'cloudDb'];

const BackupSyncScreen = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(() => (tabFromUrl && BACKUP_TAB_IDS.includes(tabFromUrl) ? tabFromUrl : 'backup'));

  const { settings, updateSetting } = useSettings();
  const keyboardHandler = getPOSKeyboardHandler();

  const [backupList, setBackupList] = useState([]);
  const [backupRunning, setBackupRunning] = useState(false);
  const [dbSqlDumpRunning, setDbSqlDumpRunning] = useState(false);
  const [dbCustomDumpRunning, setDbCustomDumpRunning] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [restoreRunning, setRestoreRunning] = useState(false);

  useEffect(() => {
    if (tabFromUrl && BACKUP_TAB_IDS.includes(tabFromUrl)) setActiveTab(tabFromUrl);
  }, [tabFromUrl]);

  const setTab = useCallback((tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'backup' ? {} : { tab: tabId }, { replace: true });
  }, [setSearchParams]);

  const handleSettingChange = useCallback((key, value) => {
    const safeValue = value === null ? '' : value;
    updateSetting(key, safeValue);
  }, [updateSetting]);

  const loadBackupList = useCallback(async () => {
    try {
      const res = await get('/backup/list');
      if (res.success && Array.isArray(res.data)) setBackupList(res.data);
    } catch (e) {
      setBackupList([]);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'backup') loadBackupList();
  }, [activeTab, loadBackupList]);

  const runBackupNow = useCallback(async () => {
    setBackupRunning(true);
    try {
      const res = await post('/backup/run', {});
      if (res.success) {
        const drive = res.data?.googleDrive;
        if (drive && !drive.success) {
          alert((t('settings.backupCreated') || 'Backup created successfully.') + '\n\n' + (t('settings.backupDriveUploadFailed') || 'Google Drive upload failed:') + ' ' + (drive.error || 'Unknown error'));
        } else if (drive && drive.success) {
          alert(t('settings.backupCreated') || 'Backup created successfully. ' + (t('settings.backupDriveUploadOk') || 'Uploaded to Google Drive.'));
        } else {
          alert(t('settings.backupCreated') || 'Backup created successfully.');
        }
        loadBackupList();
      } else {
        alert(res.message || t('settings.backupFailed'));
      }
    } catch (e) {
      alert(e?.message || t('settings.backupFailed'));
    } finally {
      setBackupRunning(false);
    }
  }, [loadBackupList, t]);

  const runRestore = useCallback(async () => {
    if (!restoreFile) {
      alert(t('settings.backupRestoreFile') || 'Choose a backup file first.');
      return;
    }
    if (!window.confirm(t('settings.backupRestoreConfirm') || 'This will replace ALL current data with the backup. Are you sure?')) return;
    setRestoreRunning(true);
    try {
      const res = await postFile('/backup/restore', restoreFile);
      if (res.success) {
        alert(t('settings.backupRestoreSuccess') || 'Database restored successfully. Reload the page to see the restored data.');
        setRestoreFile(null);
        window.location.reload();
      } else {
        alert((t('settings.backupRestoreFailed') || 'Restore failed.') + ' ' + (res.message || ''));
      }
    } catch (e) {
      alert((t('settings.backupRestoreFailed') || 'Restore failed.') + ' ' + (e?.message || ''));
    } finally {
      setRestoreRunning(false);
    }
  }, [restoreFile, t]);

  const runDbSqlDumpNow = useCallback(async () => {
    setDbSqlDumpRunning(true);
    try {
      const res = await post('/backup/db-dump', {});
      if (res.success) {
        const file = res.data?.fileName || 'db dump';
        alert((t('settings.backupCreated') || 'Backup created successfully.') + `\n\nDB Dump: ${file}`);
      } else {
        alert(res.message || 'DB dump failed');
      }
    } catch (e) {
      alert(e?.message || 'DB dump failed');
    } finally {
      setDbSqlDumpRunning(false);
    }
  }, [t]);

  const runDbCustomDumpNow = useCallback(async () => {
    setDbCustomDumpRunning(true);
    try {
      const res = await post('/backup/db-dump-custom', {});
      if (res.success) {
        const file = res.data?.fileName || 'db dump';
        alert((t('settings.backupCreated') || 'Backup created successfully.') + `\n\nDB Dump (.dump): ${file}`);
      } else {
        alert(res.message || 'DB dump failed');
      }
    } catch (e) {
      alert(e?.message || 'DB dump failed');
    } finally {
      setDbCustomDumpRunning(false);
    }
  }, [t]);

  const saveSettings = useCallback(async () => {
    try {
      const result = await post('/settings', settings);
      if (result.success) {
        alert(t('settings.settingsSaved'));
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      alert(t('settings.settingsFailed'));
    }
  }, [settings, t]);

  useEffect(() => {
    registerPOSShortcuts({ saveSettings });
    return () => keyboardHandler.unregisterKey('F10');
  }, [saveSettings, keyboardHandler]);

  const tabs = useMemo(() => ([
    { id: 'backup', label: t('settings.backup') || 'Backup' },
    { id: 'cloudDb', label: t('settings.cloudDb') || 'Google Cloud database sync' },
  ]), [t]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', backgroundColor: 'var(--bg-main)', overflow: 'hidden' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
        <div className="top-tab-bar-wrap">
          <div style={{ padding: '0.5rem 2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <kbd style={{ padding: '4px 8px', fontSize: '0.75rem', fontWeight: 700, border: '1px solid var(--border-light)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-main)' }}>F10</kbd>
            <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)', fontWeight: 600 }}>{t('settings.shortcutSave')}</span>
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
          <div style={{ maxWidth: '900px' }}>
            {activeTab === 'backup' && (
              <div className="settings-section animate-fade-in" style={{ color: 'var(--text-main)' }}>
                <h3 style={{ fontSize: '1.5rem', marginBottom: '2rem', color: 'var(--text-main)' }}>{t('settings.backup')}</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                    <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '0.75rem', color: 'var(--text-main)' }}>{t('settings.backupAutomatic')}</h4>
                    <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.8125rem', color: 'var(--text-muted)', fontWeight: '600' }}>{t('settings.backupType')}</p>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: '600', marginBottom: '1rem', color: 'var(--text-main)' }}>
                      <input
                        type="checkbox"
                        checked={!!settings.backupEnabled}
                        onChange={(e) => handleSettingChange('backupEnabled', e.target.checked)}
                        style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                      />
                      {t('settings.backupEnabled')}
                    </label>
                    <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{t('settings.backupEnabledDesc')}</p>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: '700', marginBottom: '1rem', color: 'var(--text-main)' }}>
                      <input
                        type="checkbox"
                        checked={!!settings.backupDbSqlEnabled}
                        onChange={(e) => handleSettingChange('backupDbSqlEnabled', e.target.checked)}
                        style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                      />
                      DB Backup (.sql) also at schedule time
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: '700', marginBottom: '1rem', color: 'var(--text-main)' }}>
                      <input
                        type="checkbox"
                        checked={!!settings.backupDbDumpEnabled}
                        onChange={(e) => handleSettingChange('backupDbDumpEnabled', e.target.checked)}
                        style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                      />
                      DB Backup (.dump) also at schedule time (recommended)
                    </label>

                    <div style={{ marginBottom: '1rem' }}>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.backupLocalPath')}</label>
                      <input
                        type="text"
                        value={settings?.backupLocalPath ?? ''}
                        onChange={(e) => handleSettingChange('backupLocalPath', e.target.value)}
                        placeholder={t('settings.backupLocalPathPlaceholder')}
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                      />
                      <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('settings.backupLocalPathDesc')}</p>
                    </div>

                    <div style={{ marginBottom: '1rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: '600', marginBottom: '0.5rem', color: 'var(--text-main)' }}>
                        <input
                          type="checkbox"
                          checked={!!settings.backupToGoogleDrive}
                          onChange={(e) => handleSettingChange('backupToGoogleDrive', e.target.checked)}
                          style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                        />
                        {t('settings.backupToGoogleDrive')}
                      </label>
                      <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('settings.backupGoogleDriveCredsHint')}</p>
                      <div style={{ marginBottom: '0.75rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8125rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.backupGoogleDriveClientId')}</label>
                        <input
                          type="text"
                          value={settings?.backupGoogleDriveClientId ?? ''}
                          onChange={(e) => handleSettingChange('backupGoogleDriveClientId', e.target.value)}
                          placeholder={t('settings.backupGoogleDriveClientIdPlaceholder')}
                          style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div style={{ marginBottom: '0.75rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8125rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.backupGoogleDriveClientSecret')}</label>
                        <input
                          type="password"
                          value={settings?.backupGoogleDriveClientSecret ?? ''}
                          onChange={(e) => handleSettingChange('backupGoogleDriveClientSecret', e.target.value)}
                          placeholder={t('settings.backupGoogleDriveClientSecretPlaceholder')}
                          style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div style={{ marginBottom: '0.75rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8125rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.backupGoogleDriveRefreshToken')}</label>
                        <input
                          type="password"
                          value={settings?.backupGoogleDriveRefreshToken ?? ''}
                          onChange={(e) => handleSettingChange('backupGoogleDriveRefreshToken', e.target.value)}
                          placeholder={t('settings.backupGoogleDriveRefreshTokenPlaceholder')}
                          style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div style={{ marginBottom: '1rem' }}>
                        <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8125rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.backupGoogleDriveFolderId')}</label>
                        <input
                          type="text"
                          value={settings?.backupGoogleDriveFolderId ?? ''}
                          onChange={(e) => handleSettingChange('backupGoogleDriveFolderId', e.target.value)}
                          placeholder={t('settings.backupGoogleDriveFolderIdPlaceholder')}
                          style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                        />
                        <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('settings.backupGoogleDriveDesc')}</p>
                      </div>
                    </div>

                    <div style={{ marginBottom: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-light)' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: '700', marginBottom: '0.5rem', color: 'var(--text-main)' }}>
                        <input
                          type="checkbox"
                          checked={!!settings.backupToR2}
                          onChange={(e) => handleSettingChange('backupToR2', e.target.checked)}
                          style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                        />
                        Cloudflare R2 upload (simple)
                      </label>
                      <p style={{ margin: '0 0 0.75rem 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Uses S3-compatible keys (no refresh tokens). Create an R2 bucket and API token/keys, then fill below.
                      </p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                        <div>
                          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8125rem', fontWeight: '700' }}>Account ID</label>
                          <input
                            type="text"
                            value={settings?.backupR2AccountId ?? ''}
                            onChange={(e) => handleSettingChange('backupR2AccountId', e.target.value)}
                            style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8125rem', fontWeight: '700' }}>Bucket</label>
                          <input
                            type="text"
                            value={settings?.backupR2Bucket ?? ''}
                            onChange={(e) => handleSettingChange('backupR2Bucket', e.target.value)}
                            style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                          />
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                        <div>
                          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8125rem', fontWeight: '700' }}>Access Key ID</label>
                          <input
                            type="text"
                            value={settings?.backupR2AccessKeyId ?? ''}
                            onChange={(e) => handleSettingChange('backupR2AccessKeyId', e.target.value)}
                            style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8125rem', fontWeight: '700' }}>Secret Access Key</label>
                          <input
                            type="password"
                            value={settings?.backupR2SecretAccessKey ?? ''}
                            onChange={(e) => handleSettingChange('backupR2SecretAccessKey', e.target.value)}
                            style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                          />
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.75rem', alignItems: 'end' }}>
                        <div>
                          <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.8125rem', fontWeight: '700' }}>Prefix (folder)</label>
                          <input
                            type="text"
                            value={settings?.backupR2Prefix ?? 'pos-backups'}
                            onChange={(e) => handleSettingChange('backupR2Prefix', e.target.value)}
                            style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await get('/backup/r2-test');
                              alert(res.success ? 'R2 connection OK' : (res.message || 'R2 test failed'));
                            } catch (e) {
                              alert(e?.message || 'R2 test failed');
                            }
                          }}
                          style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: '700', cursor: 'pointer' }}
                        >
                          Test R2
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                      <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.backupRetentionDays')}</label>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={settings?.backupRetentionDays ?? 7}
                          onChange={(e) => handleSettingChange('backupRetentionDays', e.target.value)}
                          style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                        />
                        <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('settings.backupRetentionDesc')}</p>
                      </div>
                      <div>
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.backupScheduleTime')}</label>
                        <input
                          type="time"
                          value={settings?.backupScheduleTime ?? '02:00'}
                          onChange={(e) => handleSettingChange('backupScheduleTime', e.target.value)}
                          style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                        />
                        <p style={{ margin: '0.35rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('settings.backupScheduleDesc')}</p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={backupRunning || !(settings?.backupLocalPath || '').trim()}
                      onClick={runBackupNow}
                      style={{ padding: '0.75rem 1.5rem', borderRadius: 'var(--radius-md)', border: 'none', backgroundColor: 'var(--primary)', color: '#fff', fontWeight: '600', cursor: backupRunning ? 'wait' : 'pointer' }}
                    >
                      {backupRunning ? t('settings.backupRunning') : t('settings.runBackupNow')}
                    </button>

                    <button
                      type="button"
                      disabled={dbSqlDumpRunning || !(settings?.backupLocalPath || '').trim()}
                      onClick={runDbSqlDumpNow}
                      style={{ padding: '0.75rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: '700', cursor: dbSqlDumpRunning ? 'wait' : 'pointer', marginLeft: 12 }}
                      title="Creates a PostgreSQL SQL backup using pg_dump"
                    >
                      {dbSqlDumpRunning ? 'DB Backup Running…' : 'DB Backup (.sql)'}
                    </button>

                    <button
                      type="button"
                      disabled={dbCustomDumpRunning || !(settings?.backupLocalPath || '').trim()}
                      onClick={runDbCustomDumpNow}
                      style={{ padding: '0.75rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: '700', cursor: dbCustomDumpRunning ? 'wait' : 'pointer', marginLeft: 12 }}
                      title="Creates a PostgreSQL custom-format dump (.dump) using pg_dump -Fc"
                    >
                      {dbCustomDumpRunning ? 'DB Backup Running…' : 'DB Backup (.dump)'}
                    </button>
                  </div>

                  <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                    <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '0.75rem', color: 'var(--text-main)' }}>{t('settings.recentBackups')}</h4>
                    {backupList.length === 0 ? (
                      <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>{t('settings.noBackupsYet')}</p>
                    ) : (
                      <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.875rem', color: 'var(--text-main)', maxHeight: 420, overflowY: 'auto' }}>
                        {backupList.map((b) => (
                          <li key={b.name} style={{ marginBottom: '0.25rem' }}>
                            {b.name} — {(b.size / 1024).toFixed(1)} KB — {new Date(b.date).toLocaleString()}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                    <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '0.75rem', color: 'var(--text-main)' }}>{t('settings.backupRestore')}</h4>
                    <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{t('settings.backupRestoreDesc')}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', cursor: 'pointer', fontSize: '0.875rem' }}>
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
                          style={{ display: 'none' }}
                        />
                        {t('settings.backupRestoreFile')}
                      </label>
                      {restoreFile && <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>{restoreFile.name}</span>}
                      <button
                        type="button"
                        disabled={restoreRunning || !restoreFile}
                        onClick={runRestore}
                        style={{ padding: '0.75rem 1.5rem', borderRadius: 'var(--radius-md)', border: 'none', backgroundColor: 'var(--primary)', color: '#fff', fontWeight: '600', cursor: restoreRunning || !restoreFile ? 'not-allowed' : 'pointer', opacity: restoreFile ? 1 : 0.6 }}
                      >
                        {restoreRunning ? t('settings.backupRestoreRunning') : t('settings.backupRestoreButton')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'cloudDb' && (
              <div className="settings-section animate-fade-in" style={{ color: 'var(--text-main)' }}>
                <h3 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>{t('settings.cloudDb')}</h3>
                <p style={{ marginTop: 0, marginBottom: '1.5rem', color: 'var(--text-muted)' }}>{t('settings.cloudDbDesc')}</p>

                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: '600', marginBottom: '1rem', color: 'var(--text-main)' }}>
                    <input
                      type="checkbox"
                      checked={!!settings.cloudDbEnabled}
                      onChange={(e) => handleSettingChange('cloudDbEnabled', e.target.checked)}
                      style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                    />
                    {t('settings.cloudDbEnabled')}
                  </label>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: '1rem', marginBottom: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbHost')}</label>
                      <input
                        type="text"
                        value={settings?.cloudDbHost ?? ''}
                        onChange={(e) => handleSettingChange('cloudDbHost', e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbPort')}</label>
                      <input
                        type="number"
                        value={settings?.cloudDbPort ?? 5432}
                        onChange={(e) => handleSettingChange('cloudDbPort', e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbName')}</label>
                      <input
                        type="text"
                        value={settings?.cloudDbName ?? ''}
                        onChange={(e) => handleSettingChange('cloudDbName', e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbUser')}</label>
                      <input
                        type="text"
                        value={settings?.cloudDbUser ?? ''}
                        onChange={(e) => handleSettingChange('cloudDbUser', e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                      />
                    </div>
                  </div>

                  <div style={{ marginBottom: '1rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbPassword')}</label>
                    <input
                      type="password"
                      value={settings?.cloudDbPassword ?? ''}
                      onChange={(e) => handleSettingChange('cloudDbPassword', e.target.value)}
                      style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                    />
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: '600', marginBottom: '1rem', color: 'var(--text-main)' }}>
                    <input
                      type="checkbox"
                      checked={!!settings.cloudDbSsl}
                      onChange={(e) => handleSettingChange('cloudDbSsl', e.target.checked)}
                      style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                    />
                    {t('settings.cloudDbSsl')}
                  </label>

                  <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await get('/settings/cloud-test');
                          alert(res.success ? (t('settings.cloudDbTestOk') || 'Connection successful.') : (t('settings.cloudDbTestFail') || 'Connection failed:') + ' ' + (res.error || ''));
                        } catch (e) {
                          alert((t('settings.cloudDbTestFail') || 'Connection failed:') + ' ' + (e?.message || ''));
                        }
                      }}
                      style={{ padding: '0.5rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--secondary)', color: 'var(--text-main)', fontWeight: '600', cursor: 'pointer' }}
                    >
                      {t('settings.cloudDbTest')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(t('settings.cloudDbSyncSchemaConfirm') || 'Create tables on cloud database (if they do not exist)?')) return;
                        try {
                          const res = await post('/settings/cloud-sync-schema', {});
                          alert(res.success ? (t('settings.cloudDbSyncSchemaOk') || 'Schema synced.') : (res.error || 'Failed.'));
                        } catch (e) {
                          alert((e?.message) || 'Failed.');
                        }
                      }}
                      style={{ padding: '0.5rem 1rem', borderRadius: 'var(--radius-md)', border: 'none', backgroundColor: 'var(--primary)', color: '#fff', fontWeight: '600', cursor: 'pointer' }}
                    >
                      {t('settings.cloudDbSyncSchema')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div style={{ marginTop: '2rem', borderTop: '1px solid var(--border-light)', paddingTop: '1.5rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={saveSettings}
                data-pos-action="save"
                style={{
                  padding: '1rem 3rem',
                  backgroundColor: 'var(--primary)',
                  color: 'white',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '1rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                  boxShadow: 'var(--shadow-lg)',
                  transition: 'all var(--transition-fast)'
                }}
                onMouseOver={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
                onMouseOut={(e) => e.currentTarget.style.transform = 'translateY(0)'}
              >
                {t('settings.commitChanges') || 'Commit Changes'} <kbd style={{ marginLeft: 6, padding: '2px 6px', fontSize: 11, border: '1px solid rgba(255,255,255,0.4)', borderRadius: 4, background: 'rgba(0,0,0,0.2)', fontWeight: 700 }}>F10</kbd>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BackupSyncScreen;

