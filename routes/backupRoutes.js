const express = require('express');
const router = express.Router();
const multer = require('multer');
const auth = require('../middleware/auth');
const { Setting } = require('../models');
const {
  createBackup,
  cleanupOldBackups,
  listBackups,
  uploadToGoogleDrive,
  restoreFromBackup
} = require('../utils/backupService');

const uploadRestore = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/json' || file.originalname.endsWith('.json')) {
      cb(null, true);
    } else {
      cb(new Error('Only JSON backup files are allowed'), false);
    }
  }
});

/**
 * Build settings object from DB (key -> value)
 */
async function getSettings() {
  const rows = await Setting.findAll();
  const obj = {};
  rows.forEach((s) => {
    obj[s.key] = s.value;
  });
  return obj;
}

/**
 * GET /api/backup/list - list backup files (from local path in settings)
 */
router.get('/list', auth, async (req, res) => {
  try {
    const settings = await getSettings();
    const localPath = settings.backupLocalPath || '';
    const list = listBackups(localPath);
    res.json({ success: true, data: list });
  } catch (err) {
    console.error('Backup list error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/backup/run - create backup now, then cleanup old ones.
 * Uses settings: backupLocalPath, backupToGoogleDrive, backupRetentionDays, backupGoogleDriveFolderId.
 */
router.post('/run', auth, async (req, res) => {
  try {
    const settings = await getSettings();
    const localPath = (settings.backupLocalPath || '').trim();
    if (!localPath) {
      return res.status(400).json({
        success: false,
        message: 'Backup path is not set. Configure it in Settings > Backup.'
      });
    }

    const storeName = (settings.storeName || '').trim() || null;
    const result = await createBackup(localPath, storeName);
    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.error || 'Backup failed'
      });
    }

    const retentionDays = Math.max(1, parseInt(settings.backupRetentionDays, 10) || 7);
    const deleted = cleanupOldBackups(localPath, retentionDays);

    let driveResult = null;
    if (settings.backupToGoogleDrive && result.filePath) {
      const folderId = (settings.backupGoogleDriveFolderId || process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim();
      const driveOptions = {
        clientId: settings.backupGoogleDriveClientId,
        clientSecret: settings.backupGoogleDriveClientSecret,
        refreshToken: settings.backupGoogleDriveRefreshToken
      };
      driveResult = await uploadToGoogleDrive(result.filePath, folderId || undefined, driveOptions);
    }

    res.json({
      success: true,
      message: 'Backup created',
      data: {
        fileName: result.fileName,
        size: result.size,
        localPath: result.filePath,
        deletedOld: deleted,
        retentionDays,
        googleDrive: driveResult
          ? { success: driveResult.success, fileId: driveResult.fileId, error: driveResult.error }
          : null
      }
    });
  } catch (err) {
    console.error('Backup run error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * POST /api/backup/restore - restore database from uploaded backup JSON file
 * Expects multipart file field: backupFile
 */
router.post('/restore', auth, uploadRestore.single('backupFile'), async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        success: false,
        message: 'No backup file uploaded. Choose a JSON backup file.'
      });
    }

    const raw = req.file.buffer.toString('utf8');
    let data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return res.status(400).json({
        success: false,
        message: 'Invalid JSON in backup file.'
      });
    }

    const result = await restoreFromBackup(data);
    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: result.error || 'Restore failed'
      });
    }

    res.json({ success: true, message: result.message });
  } catch (err) {
    console.error('Backup restore error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
