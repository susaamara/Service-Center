import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from 'react-i18next';
import { post, get, postFile } from '../utils/api';
import { getPOSKeyboardHandler, registerPOSShortcuts } from '../utils/keyboardHandler';
import UserManagement from './UserManagement';
import POSSystemTest from './POSSystemTest';

const SETTINGS_TAB_IDS = ['store', 'finance', 'language', 'users', 'system', 'systemTest', 'backup'];

const SettingsScreen = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAdmin, isManager } = useAuth();
  const { settings, updateSetting } = useSettings();
  const canAccessAdminTabs = isAdmin || isManager;
  const { setThemeMode, setThemeColor, setCustomBrandColor, customBrandColor, themeMode } = useTheme();
  const { t, i18n } = useTranslation();
  const keyboardHandler = getPOSKeyboardHandler();
  const tabFromUrl = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(() => (tabFromUrl && SETTINGS_TAB_IDS.includes(tabFromUrl) ? tabFromUrl : 'store'));

  useEffect(() => {
    if (tabFromUrl && SETTINGS_TAB_IDS.includes(tabFromUrl)) setActiveTab(tabFromUrl);
  }, [tabFromUrl]);

  const setTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'store' ? {} : { tab: tabId }, { replace: true });
  };
  const [customColorInput, setCustomColorInput] = useState(customBrandColor || '#6366f1');
  const [backupList, setBackupList] = useState([]);
  const [backupRunning, setBackupRunning] = useState(false);
  const [restoreFile, setRestoreFile] = useState(null);
  const [restoreRunning, setRestoreRunning] = useState(false);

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
  }, [settings]);

  useEffect(() => {
    registerPOSShortcuts({ saveSettings });
    return () => keyboardHandler.unregisterKey('F10');
  }, [saveSettings, keyboardHandler]);

  const handleSettingChange = (key, value) => {
    // Ensure value is not null to prevent database constraint violations
    const safeValue = value === null ? '' : value;
    updateSetting(key, safeValue);
    // Debounced auto-save or indicator could be added here
  };

  const handleLanguageChange = (lang) => {
    i18n.changeLanguage(lang);
    handleSettingChange('language', lang);
  };

  const handleThemeColorChange = (hue) => {
    setThemeColor(hue);
    handleSettingChange('themeColor', hue);
  };

  const handleThemeModeChange = (mode) => {
    setThemeMode(mode);
    handleSettingChange('themeMode', mode);
    handleSettingChange('darkMode', mode === 'dark');
  };

  const handleCustomColorChange = (color) => {
    setCustomColorInput(color);
    setCustomBrandColor(color);
    handleSettingChange('customBrandColor', color);
  };

  const handleLogoUpload = async (file) => {
    const formData = new FormData();
    formData.append('logo', file);

    try {
      const token = localStorage.getItem('token');
      const headers = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch('/api/settings/upload-logo', {
        method: 'POST',
        body: formData,
        headers: headers
      });

      const result = await response.json();

      if (result.success) {
        updateSetting('logoPath', result.filename);
        alert(t('settings.logoUploadSuccess'));
      } else {
        alert(result.message || t('settings.logoUploadFailed'));
      }
    } catch (error) {
      console.error('Error uploading logo:', error);
      alert(t('settings.logoUploadError'));
    }
  };

  const tabs = [
    { id: 'backup', labelKey: 'settings.backup', icon: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12' },
    { id: 'store', labelKey: 'settings.store', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { id: 'finance', labelKey: 'settings.finance', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { id: 'language', labelKey: 'settings.language', icon: 'M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129' },
    { id: 'users', labelKey: 'settings.users', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
    { id: 'system', labelKey: 'settings.system', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' },
    { id: 'systemTest', labelKey: 'settings.systemTest', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  ];

  // Alt+1-9 shortcuts for tabs
  useEffect(() => {
    const handleShortcuts = (e) => {
      if (e.altKey) {
        const k = e.key.toLowerCase();
        if (['1','2','3','4','5','6','7','8','9'].includes(k)) {
          const idx = parseInt(k) - 1;
          if (tabs[idx]) {
            e.preventDefault();
            setTab(tabs[idx].id);
          }
        }
      }
    };
    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', backgroundColor: 'var(--bg-main)', overflow: 'hidden' }}>
      {/* Main content only – sub-navigation is in the app sidebar; Alt+1–7 still switch tabs */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
        {/* Commit shortcut + tab bar */}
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
                title={t(tab.labelKey)}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '2rem', minHeight: 0 }}>
          <div style={{ maxWidth: '800px' }}>

          {activeTab === 'store' && (
            <div className="settings-section animate-fade-in">
              <h3 style={{ fontSize: '1.5rem', marginBottom: '2rem' }}>{t('settings.storeIdentity')}</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.storeName')}</label>
                  <input type="text" value={settings?.storeName ?? ''} onChange={(e) => handleSettingChange('storeName', e.target.value)} style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none' }} />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.storePhone')}</label>
                  <input type="text" value={settings?.storePhone ?? ''} onChange={(e) => handleSettingChange('storePhone', e.target.value)} style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none' }} />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.companyLogo')}</label>
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                    {settings.logoPath && settings.logoPath !== '' && (
                      <img
                        src={settings.logoPath.startsWith('http') ? settings.logoPath : `/uploads/${settings.logoPath}`}
                        alt={t('settings.currentLogo')}
                        style={{ width: '80px', height: '80px', objectFit: 'contain', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)' }}
                      />
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          handleLogoUpload(e.target.files[0]);
                        }
                      }}
                      style={{ padding: '0.5rem', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-main)' }}
                    />
                    {settings.logoPath && settings.logoPath !== '' && (
                      <button
                        onClick={() => handleSettingChange('logoPath', '')}
                        style={{ padding: '0.5rem 1rem', backgroundColor: 'var(--danger)', color: 'white', border: 'none', borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
                      >
                        {t('settings.remove')}
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.storeEmail')}</label>
                  <input type="email" value={settings?.storeEmail ?? ''} onChange={(e) => handleSettingChange('storeEmail', e.target.value)} placeholder={t('settings.storeEmailPlaceholder')} style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none' }} />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.storeAddress')}</label>
                  <textarea rows="3" value={settings?.storeAddress ?? ''} onChange={(e) => handleSettingChange('storeAddress', e.target.value)} style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none', resize: 'vertical' }} />
                </div>
                <div style={{ gridColumn: '1 / -1', padding: '1.25rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem' }}>{t('settings.autoSaveNonInventory')}</h4>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{t('settings.autoSaveNonInventoryDesc')}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!settings.autoSaveNonInventory}
                    onChange={(e) => handleSettingChange('autoSaveNonInventory', e.target.checked)}
                    style={{ width: '24px', height: '24px', accentColor: 'var(--primary)' }}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'finance' && (
            <div className="settings-section animate-fade-in">
              <h3 style={{ fontSize: '1.5rem', marginBottom: '2rem' }}>{t('settings.financialControls')}</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.currency')}</label>
                  <select value={settings?.currency ?? ''} onChange={(e) => handleSettingChange('currency', e.target.value)} style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none', backgroundColor: 'var(--bg-card)' }}>
                    <option value="LKR">LKR (රු)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.taxRate')}</label>
                  <input type="number" value={settings?.taxRate ?? ''} onChange={(e) => handleSettingChange('taxRate', e.target.value)} style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none' }} />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.lowStockThreshold')}</label>
                  <input type="number" value={settings?.lowStockThreshold ?? ''} onChange={(e) => handleSettingChange('lowStockThreshold', e.target.value)} style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none' }} />
                  <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('settings.inventoryAlertHint')}</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'language' && (
            <div className="settings-section animate-fade-in">
              <h3 style={{ fontSize: '1.5rem', marginBottom: '2rem' }}>{t('settings.languageAndLocalization')}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                  <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '1rem' }}>{t('settings.interfaceLanguage')}</h4>
                  <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                    {t('settings.selectLanguageDesc')}
                  </p>
                  <select
                    value={settings?.language || 'en'}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.875rem',
                      borderRadius: 'var(--radius-md)',
                      border: '2px solid var(--border-light)',
                      outline: 'none',
                      backgroundColor: 'var(--bg-main)',
                      fontSize: '1rem',
                      fontWeight: '600',
                      color: 'var(--text-main)',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="en">🇬🇧 {t('settings.english')}</option>
                    <option value="si">🇱🇰 {t('settings.sinhala')}</option>
                    <option value="ta">🇱🇰 {t('settings.tamil')}</option>
                    <option value="singlish">🇱🇰 {t('settings.singlish')}</option>
                  </select>
                  <div style={{ marginTop: '1rem', padding: '1rem', backgroundColor: 'var(--primary-subtle)', borderRadius: 'var(--radius-md)', border: '1px solid var(--primary-light)' }}>
                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-main)' }}>
                      <strong>{t('settings.currentLanguage')}:</strong> {settings.language === 'en' ? t('settings.english') : settings.language === 'si' ? t('settings.sinhala') : settings.language === 'ta' ? t('settings.tamil') : t('settings.singlish')}
                    </p>
                    <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {t('settings.languageApplyNote')}
                    </p>
                  </div>
                </div>

                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                  <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '1rem' }}>{t('settings.languageFeatures')}</h4>
                  <ul style={{ margin: 0, paddingLeft: '1.5rem', color: 'var(--text-muted)', fontSize: '0.875rem', lineHeight: '1.8' }}>
                    <li><strong>{t('settings.english')}:</strong> {t('settings.langEnglishDesc')}</li>
                    <li><strong>{t('settings.sinhala')}:</strong> {t('settings.langSinhalaDesc')}</li>
                    <li><strong>{t('settings.tamil')}:</strong> {t('settings.langTamilDesc')}</li>
                    <li><strong>{t('settings.singlish')}:</strong> {t('settings.langSinglishDesc')}</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'users' && <UserManagement />}
          {activeTab === 'systemTest' && <POSSystemTest />}

          {activeTab === 'system' && (
            <div className="settings-section animate-fade-in">
              <h3 style={{ fontSize: '1.5rem', marginBottom: '2rem' }}>{t('settings.interfaceAndSystem')}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                {/* Theme Mode: Light / Dark / System Default */}
                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                  <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '0.75rem' }}>{t('settings.theme')}</h4>
                  <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                    {t('settings.themeDesc')}
                  </p>
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    {[
                      { id: 'light', labelKey: 'settings.light', icon: '☀️' },
                      { id: 'dark', labelKey: 'settings.dark', icon: '🌙' },
                      { id: 'system', labelKey: 'settings.systemDefault', icon: '💻' }
                    ].map(opt => (
                      <label
                        key={opt.id}
                        style={{
                          flex: '1',
                          minWidth: '120px',
                          padding: '0.875rem 1.25rem',
                          borderRadius: 'var(--radius-md)',
                          border: `2px solid ${(themeMode || settings.themeMode || 'light') === opt.id ? 'var(--primary)' : 'var(--border-light)'}`,
                          backgroundColor: (themeMode || settings.themeMode || 'light') === opt.id ? 'var(--primary-subtle)' : 'var(--bg-main)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          fontWeight: 600,
                          transition: 'all var(--transition-fast)'
                        }}
                      >
                        <input
                          type="radio"
                          name="theme-mode"
                          value={opt.id}
                          checked={(themeMode || settings.themeMode || 'light') === opt.id}
                          onChange={() => handleThemeModeChange(opt.id)}
                          style={{ accentColor: 'var(--primary)' }}
                        />
                        <span>{opt.icon}</span>
                        {t(opt.labelKey)}
                      </label>
                    ))}
                  </div>
                </div>

                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                  <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '1rem' }}>{t('settings.receiptWorkflow')}</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.receiptPrinter')}</label>
                      <select value={settings?.receiptPrinter ?? ''} onChange={(e) => handleSettingChange('receiptPrinter', e.target.value)} style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)' }}>
                        <option value="Thermal">{t('settings.thermal80')}</option>
                        <option value="Xprinter365B">{t('settings.xprinter365B')}</option>
                        <option value="POS80mm">{t('settings.pos80mm')}</option>
                        <option value="Default">{t('settings.defaultPrinter')}</option>
                        <option value="PDF">{t('settings.cloudPdf')}</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.paperSize')}</label>
                      <select value={settings?.receiptPaperSize ?? ''} onChange={(e) => handleSettingChange('receiptPaperSize', e.target.value)} style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)' }}>
                        <option value="Thermal">{t('settings.thermal80mm')}</option>
                        <option value="A4">{t('settings.a4Standard')}</option>
                        <option value="Letter">{t('settings.usLetter')}</option>
                      </select>
                    </div>
                  </div>
                  <p style={{ margin: '0.75rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>{t('settings.receiptLayoutHint')}</p>
                  <div style={{ marginTop: '1rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.silentPrintLabel')}</label>
                    <input
                      type="text"
                      value={settings?.silentPrintBridgeUrl ?? ''}
                      onChange={(e) => handleSettingChange('silentPrintBridgeUrl', e.target.value)}
                      placeholder={t('settings.silentPrintPlaceholder')}
                      style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', boxSizing: 'border-box' }}
                    />
                    <p style={{ margin: '0.5rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('settings.silentPrintDesc')}</p>
                    <p style={{ margin: '0.5rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('settings.receiptPrintHeaderTip')}</p>
                  </div>
                  <div style={{ marginTop: '1rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: '600' }}>
                      <input
                        type="checkbox"
                        checked={!!settings?.receiptAutoCut}
                        onChange={(e) => handleSettingChange('receiptAutoCut', e.target.checked)}
                        style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                      />
                      {t('settings.receiptAutoCut')}
                    </label>
                    <p style={{ margin: '0.35rem 0 0 1.75rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('settings.receiptAutoCutDesc')}</p>
                  </div>
                  <button style={{ marginTop: '1rem', width: '100%', padding: '0.75rem 1.25rem', borderRadius: 'var(--radius-md)', border: 'none', backgroundColor: 'var(--secondary-dark)', color: 'var(--text-main)', fontWeight: '600' }}>{t('settings.testPrint')}</button>
                </div>

                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                  <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '0.5rem' }}>{t('settings.primaryBrandColor')}</h4>
                  <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                    {t('settings.pickColorDesc')}
                  </p>
                  <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    {[
                      { nameKey: 'settings.blue', h: '217', color: '#3b82f6' },
                      { nameKey: 'settings.green', h: '160', color: '#10b981' },
                      { nameKey: 'settings.purple', h: '270', color: '#8b5cf6' }
                    ].map(palette => (
                      <button
                        key={palette.name}
                        onClick={() => handleThemeColorChange(palette.h)}
                        style={{
                          height: '48px',
                          backgroundColor: palette.color,
                          borderRadius: 'var(--radius-md)',
                          border: settings.themeColor === palette.h ? '4px solid white' : 'none',
                          boxShadow: settings.themeColor === palette.h ? '0 0 0 2px ' + palette.color : 'var(--shadow-sm)',
                          cursor: 'pointer',
                          transition: 'all var(--transition-fast)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                        title={t(palette.nameKey)}
                      >
                        {settings.themeColor === palette.h && (
                          <svg style={{ width: '20px', height: '20px', color: 'white' }} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
                        )}
                      </button>
                    ))}
                  </div>

                  <div style={{ marginTop: '1.5rem', padding: '1rem', backgroundColor: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)' }}>
                    <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>{t('settings.customColor')}</label>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                      <input
                        type="color"
                        value={customColorInput}
                        onChange={(e) => handleCustomColorChange(e.target.value)}
                        style={{
                          width: '60px',
                          height: '40px',
                          border: '2px solid var(--border-light)',
                          borderRadius: 'var(--radius-md)',
                          cursor: 'pointer'
                        }}
                      />
                      <input
                        type="text"
                        value={customColorInput}
                        onChange={(e) => handleCustomColorChange(e.target.value)}
                        placeholder="#6366f1"
                        style={{
                          flex: 1,
                          padding: '0.75rem',
                          borderRadius: 'var(--radius-md)',
                          border: '1px solid var(--border-light)',
                          fontFamily: 'monospace',
                          fontSize: '0.875rem'
                        }}
                      />
                    </div>
                    <p style={{ margin: '0.75rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {t('settings.customColorDesc')}
                    </p>
                  </div>
                </div>

                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem' }}>{t('settings.soundEffects')}</h4>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{t('settings.soundEffectsDesc')}</p>
                  </div>
                  <input type="checkbox" checked={settings.soundEffects} onChange={(e) => handleSettingChange('soundEffects', e.target.checked)} style={{ width: '24px', height: '24px', accentColor: 'var(--primary)' }} />
                </div>

                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                  <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '1rem', color: 'var(--text-main)' }}>{t('settings.cloudDb')}</h4>
                  <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--text-muted)' }}>{t('settings.cloudDbDesc')}</p>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', marginBottom: '1rem', color: 'var(--text-main)' }}>
                    <input
                      type="checkbox"
                      checked={!!settings.cloudDbEnabled}
                      onChange={(e) => handleSettingChange('cloudDbEnabled', e.target.checked)}
                      style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                    />
                    {t('settings.cloudDbEnabled')}
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbHost')}</label>
                      <input
                        type="text"
                        value={settings?.cloudDbHost ?? ''}
                        onChange={(e) => handleSettingChange('cloudDbHost', e.target.value)}
                        placeholder="10.x.x.x or cloud-sql-ip"
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbPort')}</label>
                      <input
                        type="number"
                        value={settings?.cloudDbPort ?? 5432}
                        onChange={(e) => handleSettingChange('cloudDbPort', e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)' }}
                      />
                    </div>
                  </div>
                  <div style={{ marginBottom: '0.75rem' }}>
                    <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbName')}</label>
                    <input
                      type="text"
                      value={settings?.cloudDbName ?? ''}
                      onChange={(e) => handleSettingChange('cloudDbName', e.target.value)}
                      placeholder="newpos"
                      style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbUser')}</label>
                      <input
                        type="text"
                        value={settings?.cloudDbUser ?? ''}
                        onChange={(e) => handleSettingChange('cloudDbUser', e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-main)' }}>{t('settings.cloudDbPassword')}</label>
                      <input
                        type="password"
                        value={settings?.cloudDbPassword ?? ''}
                        onChange={(e) => handleSettingChange('cloudDbPassword', e.target.value)}
                        placeholder="••••••••"
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', backgroundColor: 'var(--bg-main)', color: 'var(--text-main)', boxSizing: 'border-box' }}
                      />
                    </div>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', marginBottom: '1rem', fontSize: '0.875rem', color: 'var(--text-main)' }}>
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
            </div>
          )}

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
                </div>

                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', color: 'var(--text-main)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                  <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '0.75rem', color: 'var(--text-main)' }}>{t('settings.recentBackups')}</h4>
                  {backupList.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-muted)' }}>{t('settings.noBackupsYet')}</p>
                  ) : (
                    <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.875rem', color: 'var(--text-main)' }}>
                      {backupList.slice(0, 10).map((b) => (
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

export default SettingsScreen;
