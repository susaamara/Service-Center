const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { Setting } = require('../models');
const { defaultSettings } = require('../utils/initializeSettings');
const { testCloudConnection, syncSchemaToCloud, clearCloudCache } = require('../utils/cloudDb');

async function getSettingsObject() {
  const settings = await Setting.findAll();
  const o = {};
  settings.forEach((r) => { o[r.key] = r.value; });
  return o;
}

// Get all settings (public - no auth required for initial load e.g. login page)
router.get('/', async (req, res) => {
  try {
    const settings = await Setting.findAll();
    
    // Convert settings array to an object for easier client-side access
    const settingsObj = {};
    settings.forEach(setting => {
      settingsObj[setting.key] = setting.value;
    });
    
    // If no settings in DB yet, return defaults so frontend doesn't break
    const data = Object.keys(settingsObj).length ? settingsObj : defaultSettings;
    
    res.json({
      success: true,
      data
    });
  } catch (error) {
    console.error('Error fetching settings:', error);
    // Return defaults on DB error so login page can still load
    res.json({
      success: true,
      data: defaultSettings
    });
  }
});

// Test cloud DB connection
router.get('/cloud-test', auth, async (req, res) => {
  try {
    const settings = await getSettingsObject();
    const result = await testCloudConnection(() => Promise.resolve(settings));
    res.json(result);
  } catch (err) {
    console.error('Cloud test error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Sync schema to cloud DB (create tables if not exist)
router.post('/cloud-sync-schema', auth, async (req, res) => {
  try {
    const result = await syncSchemaToCloud(getSettingsObject);
    res.json(result);
  } catch (err) {
    console.error('Cloud schema sync error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update settings
router.post('/', auth, async (req, res) => {
  try {
    const updatedSettings = req.body;
    
    // Validate required fields
    if (!updatedSettings) {
      return res.status(400).json({
        success: false,
        message: 'Settings data is required'
      });
    }
    
    // Clear cloud DB connection cache when cloud settings change so next write uses new config
    const cloudKeys = ['cloudDbEnabled', 'cloudDbHost', 'cloudDbPort', 'cloudDbName', 'cloudDbUser', 'cloudDbPassword', 'cloudDbSsl'];
    if (Object.keys(updatedSettings).some((k) => cloudKeys.includes(k))) {
      clearCloudCache();
    }

    // Update or create each setting individually
    for (const [key, value] of Object.entries(updatedSettings)) {
      // Determine the value type for storage
      // Convert null values to empty string to prevent database constraint violations
      const safeValue = value === null ? '' : value;
      const valueType = typeof safeValue;
      
      // Check if setting already exists
      const [setting, created] = await Setting.findOrCreate({
        where: { key: key },
        defaults: {
          key: key,
          value: safeValue,
          valueType: valueType
        }
      });
      
      // If setting existed, update it
      if (!created) {
        await setting.update({
          value: safeValue,
          valueType: valueType
        });
      }
    }
    
    res.json({
      success: true,
      message: 'Settings updated successfully',
      data: updatedSettings
    });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating settings'
    });
  }
});

// Upload company logo
const multer = require('multer');
const path = require('path');

// Configure multer for logo uploads
const logoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    // Generate unique filename for logo
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'logo-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ 
  storage: logoStorage,
  fileFilter: (req, file, cb) => {
    // Only allow image files
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

// Upload logo endpoint
router.post('/upload-logo', auth, upload.single('logo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No logo file provided'
      });
    }
    
    res.json({
      success: true,
      filename: req.file.filename,
      message: 'Logo uploaded successfully'
    });
  } catch (error) {
    console.error('Error uploading logo:', error);
    res.status(500).json({
      success: false,
      message: 'Error uploading logo'
    });
  }
});

module.exports = router;