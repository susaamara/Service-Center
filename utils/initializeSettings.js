const { Setting } = require('../models');

// Define default settings
const defaultSettings = {
  storeName: 'POS Store',
  storeAddress: '123 Main Street',
  storePhone: '(555) 123-4567',
  currency: 'USD',
  taxRate: 10,
  receiptPrinter: 'Thermal',
  receiptPaperSize: 'Thermal',
  receiptAutoCut: false,
  defaultPaymentMethod: 'cash',
  lowStockThreshold: 5,
  autoSaveInterval: 30,
  enableNotifications: true,
  darkMode: false,
  soundEffects: true,
  themeColor: '245', // Default Indigo
  logoPath: '', // Path to company logo
  // Automatic backup
  backupEnabled: false,
  backupLocalPath: '',
  backupToGoogleDrive: false,
  backupGoogleDriveFolderId: '',
  backupGoogleDriveClientId: '',
  backupGoogleDriveClientSecret: '',
  backupGoogleDriveRefreshToken: '',
  backupRetentionDays: 7,
  backupScheduleTime: '02:00',
  // Optional: create DB SQL backup (.sql) at schedule time
  backupDbSqlEnabled: false,
  // Optional: create DB custom-format backup (.dump) at schedule time
  backupDbDumpEnabled: false,
  // Cloudflare R2 (S3-compatible) upload
  backupToR2: false,
  backupR2AccountId: '',
  backupR2AccessKeyId: '',
  backupR2SecretAccessKey: '',
  backupR2Bucket: '',
  backupR2Prefix: 'pos-backups',
  // Frontend module toggles (Super Admin)
  enabledClientModules: ['sales', 'purchase', 'inventory', 'usersCustomers', 'reportsAnalytics', 'backupSync'],
  // UI custom labels (Super Admin)
  uiLabels: {},
  // UI visibility toggles (Super Admin). true = show, false = hide.
  uiVisibility: {
    sales: {
      vehicleType: true,
      vehicleNumber: true,
      currentKm: true,
    },
    payment: {
      nextServiceDate: true,
      nextServiceKm: true,
    },
    masters: {
      vehicleType: true,
      defaultServiceKm: true,
      nextServiceMonths: true,
    },
  },
  cloudDbEnabled: false,
  cloudDbHost: '',
  cloudDbPort: 5432,
  cloudDbName: '',
  cloudDbUser: '',
  cloudDbPassword: '',
  cloudDbSsl: false,
  autoSaveNonInventory: false
};

/**
 * Initialize default settings if they don't exist in the database
 */
const initializeDefaultSettings = async () => {
  console.log('Initializing default settings...');
  
  try {
    // Check if any settings exist in the database
    const existingSettingsCount = await Setting.count();
    
    if (existingSettingsCount === 0) {
      console.log('No settings found in database. Creating default settings...');
      
      // Create all default settings
      for (const [key, value] of Object.entries(defaultSettings)) {
        const safeValue = value === null ? '' : value;
        const valueType = typeof safeValue;
        
        await Setting.create({
          key: key,
          value: safeValue,
          valueType: valueType
        });
      }
      
      console.log('Default settings created successfully.');
    } else {
      console.log(`${existingSettingsCount} settings already exist in database. Skipping initialization.`);
      
      // Ensure all default settings exist (in case new settings were added)
      for (const [key, value] of Object.entries(defaultSettings)) {
        const safeValue = value === null ? '' : value;
        const [setting, created] = await Setting.findOrCreate({
          where: { key: key },
          defaults: {
            key: key,
            value: safeValue,
            valueType: typeof safeValue
          }
        });
        
        if (created) {
          console.log(`Created missing default setting: ${key}`);
        }
      }
    }
  } catch (error) {
    console.error('Error initializing default settings:', error);
    throw error;
  }
};

module.exports = { initializeDefaultSettings, defaultSettings };