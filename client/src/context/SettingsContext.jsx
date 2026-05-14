import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { get } from '../utils/api';
import { normalizeReceiptPrinter } from '../utils/receiptProfile';

// Define default/fallback settings state
const defaultSettings = {
  storeName: 'POS Store',
  storeAddress: '123 Main Street',
  /** Receipt address position: 'top' | 'bottom' */
  receiptStoreAddressPosition: 'bottom',
  storePhone: '(555) 123-4567',
  currency: 'LKR',
  taxRate: 10,
  receiptPrinter: 'Thermal',
  /** Optional: URL of local print bridge (Node/Electron) for silent printing. POST receipt HTML to skip browser dialog. */
  silentPrintBridgeUrl: '',
  defaultPaymentMethod: 'cash',
  lowStockThreshold: 5,
  autoSaveInterval: 30,
  enableNotifications: true,
  darkMode: false,
  soundEffects: true,
  themeColor: '245', // Default Indigo
  logoPath: '', // Path to company logo
  receiptPaperSize: 'Thermal', // Thermal, A4, Letter
  /** For Xprinter 365B / thermal: request auto-cut after receipt when using print bridge. */
  receiptAutoCut: false,
  language: 'en', // Default language: en, si, ta, singlish
  themeMode: 'light', // Theme mode: light, dark, custom
  customBrandColor: '#6366f1', // Custom brand color for custom theme mode
  backupEnabled: false,
  backupLocalPath: '',
  backupToGoogleDrive: false,
  backupGoogleDriveFolderId: '',
  backupGoogleDriveClientId: '',
  backupGoogleDriveClientSecret: '',
  backupGoogleDriveRefreshToken: '',
  backupRetentionDays: 7,
  backupScheduleTime: '02:00',
  backupDbSqlEnabled: false,
  backupDbDumpEnabled: false,
  backupToR2: false,
  backupR2AccountId: '',
  backupR2AccessKeyId: '',
  backupR2SecretAccessKey: '',
  backupR2Bucket: '',
  backupR2Prefix: 'pos-backups',
  enabledClientModules: ['sales', 'purchase', 'inventory', 'usersCustomers', 'reportsAnalytics', 'backupSync'],
  uiLabels: {},
  uiVisibility: {
    sales: { vehicleType: true, vehicleNumber: true, currentKm: true, unit: true },
    payment: { nextServiceDate: true, nextServiceKm: true },
    masters: { vehicleType: true, defaultServiceKm: true, nextServiceMonths: true },
  },
  cloudDbEnabled: false,
  cloudDbHost: '',
  cloudDbPort: 5432,
  cloudDbName: '',
  cloudDbUser: '',
  cloudDbPassword: '',
  cloudDbSsl: false,
  /** When enabled, manual/non-inventory items added on sales screen are auto-saved as products. */
  autoSaveNonInventory: false
};

// Initial state should be empty - we'll load from database
const initialSettings = {}; // Empty object to be populated from database

// Actions
const SETTING_UPDATE = 'SETTING_UPDATE';
const SETTINGS_RESET = 'SETTINGS_RESET';
const SETTINGS_LOAD_START = 'SETTINGS_LOAD_START';
const SETTINGS_LOAD_SUCCESS = 'SETTINGS_LOAD_SUCCESS';
const SETTINGS_LOAD_ERROR = 'SETTINGS_LOAD_ERROR';

// Settings Context
const SettingsContext = createContext();

// Settings Provider Component
export const SettingsProvider = ({ children }) => {
  const [settings, dispatch] = useReducer(settingsReducer, {}); // Start with empty object

  // Load settings from API on initialization
  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      dispatch({ type: SETTINGS_LOAD_START });
      const result = await get('/settings');
      if (result.success && result.data) {
        dispatch({ type: SETTINGS_LOAD_SUCCESS, payload: result.data });
      } else {
        dispatch({ type: SETTINGS_LOAD_ERROR });
      }
    } catch (error) {
      console.error('Error loading settings:', error);
      dispatch({ type: SETTINGS_LOAD_ERROR });
    }
  };

  function settingsReducer(state, action) {
    switch (action.type) {
      case SETTINGS_LOAD_START:
        return state;
      case SETTINGS_LOAD_SUCCESS: {
        const payload = { ...action.payload };
        if (payload.receiptPrinter != null) {
          payload.receiptPrinter = normalizeReceiptPrinter(payload.receiptPrinter);
        }
        return payload;
      }
      case SETTINGS_LOAD_ERROR:
        // On error, use default fallback settings
        return { ...defaultSettings };
      case SETTING_UPDATE:
        return {
          ...state,
          [action.payload.key]: action.payload.value
        };
      case SETTINGS_RESET:
        return { ...defaultSettings };
      default:
        return state;
    }
  }

  const updateSetting = (key, value) => {
    dispatch({
      type: SETTING_UPDATE,
      payload: { key, value }
    });
  };

  const resetSettings = () => {
    dispatch({ type: SETTINGS_RESET });
  };

  const value = {
    settings,
    updateSetting,
    resetSettings
  };

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
};

// Custom hook to use settings context
export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};

export default SettingsContext;