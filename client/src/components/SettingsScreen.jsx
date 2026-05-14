import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from 'react-i18next';
import { post, get, apiRequest } from '../utils/api';
import { getPOSKeyboardHandler, registerPOSShortcuts } from '../utils/keyboardHandler';
import UserManagement from './UserManagement';
import POSSystemTest from './POSSystemTest';
// Backup & Cloud DB settings moved to Backup screen.

const SETTINGS_TAB_IDS = ['store', 'finance', 'language', 'users', 'system', 'systemTest'];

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

  // i18next sometimes returns the key itself when a translation is missing.
  // This helper ensures we always show a readable fallback string in that case.
  const tFallback = useCallback((key, fallback) => {
    const val = t(key);
    return val === key ? fallback : val;
  }, [t]);

  useEffect(() => {
    if (tabFromUrl && SETTINGS_TAB_IDS.includes(tabFromUrl)) setActiveTab(tabFromUrl);
  }, [tabFromUrl]);

  const setTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'store' ? {} : { tab: tabId }, { replace: true });
  };
  const [customColorInput, setCustomColorInput] = useState(customBrandColor || '#6366f1');
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  // Backup & Cloud DB UI moved to `BackupSyncScreen`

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

  const handleChangePassword = useCallback(async () => {
    if (!pwCurrent || !pwNext) {
      alert(t('messages.requiredField') || 'Required');
      return;
    }
    setPwSaving(true);
    try {
      const res = await post('/users/password/change', { currentPassword: pwCurrent, newPassword: pwNext });
      if (!res.success) {
        alert(res.message || 'Failed');
      } else {
        alert(res.message || 'Password updated');
        setPwCurrent('');
        setPwNext('');
      }
    } catch (e) {
      alert(e.message || 'Error');
    } finally {
      setPwSaving(false);
    }
  }, [pwCurrent, pwNext, t]);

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
      const response = await apiRequest('/api/settings/upload-logo', {
        method: 'POST',
        body: formData,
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

  // Visible Settings tabs (Backup is accessed via Sidebar "Backup" menu and /settings?tab=backup).
  const tabs = useMemo(() => ([
    { id: 'store', labelKey: 'settings.store', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { id: 'finance', labelKey: 'settings.finance', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { id: 'language', labelKey: 'settings.language', icon: 'M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129' },
    { id: 'users', labelKey: 'settings.users', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
    { id: 'system', labelKey: 'settings.system', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' },
    { id: 'systemTest', labelKey: 'settings.systemTest', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  ]), []);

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
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: '600' }}>
                    {t('settings.receiptStoreAddressPosition') || 'Receipt: Store address position'}
                  </label>
                  <select
                    value={settings?.receiptStoreAddressPosition ?? 'bottom'}
                    onChange={(e) => handleSettingChange('receiptStoreAddressPosition', e.target.value)}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none', backgroundColor: 'var(--bg-card)' }}
                  >
                    <option value="top">{t('common.top') || 'Top'}</option>
                    <option value="bottom">{t('common.bottom') || 'Bottom'}</option>
                  </select>
                  <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {t('settings.receiptStoreAddressPositionHint') || 'Choose where the store address appears on the printed receipt.'}
                  </p>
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
                <div style={{ padding: '1.25rem', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-light)' }}>
                  <h4 style={{ margin: 0, fontSize: '1rem', marginBottom: '0.75rem' }}>{tFallback('settings.changePassword', 'Change password')}</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600' }}>
                        {tFallback('settings.currentPassword', 'Current password')}
                      </label>
                      <input
                        type="password"
                        value={pwCurrent}
                        onChange={(e) => setPwCurrent(e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem', fontWeight: '600' }}>
                        {tFallback('settings.newPassword', 'New password')}
                      </label>
                      <input
                        type="password"
                        value={pwNext}
                        onChange={(e) => setPwNext(e.target.value)}
                        style={{ width: '100%', padding: '0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', outline: 'none' }}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
                    <button
                      type="button"
                      onClick={handleChangePassword}
                      disabled={pwSaving}
                      style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: 'none', background: 'var(--primary)', color: '#fff', fontWeight: 800, cursor: 'pointer', opacity: pwSaving ? 0.7 : 1 }}
                    >
                      {pwSaving ? tFallback('common.saving', 'Saving...') : tFallback('settings.updatePassword', 'Update password')}
                    </button>
                  </div>
                </div>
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

                {/* Cloud DB Sync moved to `BackupSyncScreen` (/backup). */}

              </div>
            </div>
          )}

          {/* Backup UI moved to `BackupSyncScreen` (/backup). */}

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
