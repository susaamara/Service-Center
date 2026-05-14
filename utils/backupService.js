const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const AWS = require('aws-sdk');
const { sequelize } = require('../config/database');
const { QueryTypes } = require('sequelize');

/**
 * Get all public table names from PostgreSQL
 */
async function getTableNames() {
  const rows = await sequelize.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    { type: QueryTypes.SELECT }
  );
  return Array.isArray(rows) ? rows.map((r) => r.tablename) : [];
}

/**
 * Export full database to a JSON-serializable object (raw rows per table)
 */
async function exportDatabase() {
  const tableNames = await getTableNames();
  const data = { _exportedAt: new Date().toISOString(), _tables: {} };

  for (const tableName of tableNames) {
    try {
      const rows = await sequelize.query(
        `SELECT * FROM "${tableName}"`,
        { type: QueryTypes.SELECT }
      );
      data._tables[tableName] = Array.isArray(rows) ? rows : [];
    } catch (err) {
      console.error(`Backup: failed to export table ${tableName}:`, err.message);
      data._tables[tableName] = [];
    }
  }

  return data;
}

/**
 * Ensure directory exists; returns resolved absolute path or null if invalid
 */
function ensureBackupDir(localPath) {
  const trimmed = (localPath || '').trim();
  if (!trimmed) return null;
  const resolved = path.isAbsolute(trimmed) ? trimmed : path.resolve(process.cwd(), trimmed);
  try {
    fs.mkdirSync(resolved, { recursive: true });
    return resolved;
  } catch (err) {
    console.error('Backup: could not create directory:', resolved, err.message);
    return null;
  }
}

/**
 * Sanitize store name for use in filename (remove/replace invalid chars).
 */
function sanitizeStoreNameForFilename(storeName) {
  if (!storeName || typeof storeName !== 'string') return '';
  return storeName
    .trim()
    .replace(/[/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 60) || '';
}

/**
 * Create a backup file in the given directory. Returns { success, filePath, error }.
 * Optionally include storeName (Legal Store Name) in the filename.
 * Does not upload to Google Drive (handled separately if needed).
 */
async function createBackup(localPath, storeName = null) {
  const dir = ensureBackupDir(localPath);
  if (!dir) {
    return { success: false, error: 'Invalid or unwritable backup path' };
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const sanitized = sanitizeStoreNameForFilename(storeName);
  const fileName = sanitized
    ? `${sanitized}-pos-backup-${timestamp}.json`
    : `pos-backup-${timestamp}.json`;
  const filePath = path.join(dir, fileName);

  try {
    const data = await exportDatabase();
    const json = JSON.stringify(data, null, 0);
    fs.writeFileSync(filePath, json, 'utf8');
    return { success: true, filePath, fileName, size: Buffer.byteLength(json, 'utf8') };
  } catch (err) {
    console.error('Backup: create failed:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Create a PostgreSQL SQL backup using pg_dump (separate from JSON export).
 * Produces a plain SQL file (*.sql).
 *
 * Requires pg_dump to be available in PATH (usually installed with PostgreSQL).
 */
async function createDbDump(localPath, storeName = null) {
  const dir = ensureBackupDir(localPath);
  if (!dir) {
    return { success: false, error: 'Invalid or unwritable backup path' };
  }

  const dumpDir = path.join(dir, 'db-dumps');
  try {
    fs.mkdirSync(dumpDir, { recursive: true });
  } catch (err) {
    return { success: false, error: `Could not create dump directory: ${err.message}` };
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const sanitized = sanitizeStoreNameForFilename(storeName);
  const fileName = sanitized
    ? `${sanitized}-db-backup-${timestamp}.sql`
    : `db-backup-${timestamp}.sql`;
  const filePath = path.join(dumpDir, fileName);

  const host = String(process.env.DB_HOST || 'localhost');
  const port = String(process.env.DB_PORT || '5432');
  const dbName = String(process.env.DB_NAME || 'newpos');
  const user = String(process.env.DB_USERNAME || 'postgres');
  const password = String(process.env.DB_PASSWORD || '');

  return await new Promise((resolve) => {
    const args = [
      '-h', host,
      '-p', port,
      '-U', user,
      '-F', 'p', // plain SQL
      '--no-owner',
      '--no-privileges',
      '-f', filePath,
      dbName,
    ];

    const child = spawn('pg_dump', args, {
      env: { ...process.env, ...(password ? { PGPASSWORD: password } : {}) },
      windowsHide: true,
    });

    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => {
      resolve({
        success: false,
        error: `Failed to run pg_dump. Ensure PostgreSQL tools are installed and pg_dump is in PATH. ${err.message}`,
      });
    });
    child.on('close', (code) => {
      if (code !== 0) {
        resolve({
          success: false,
          error: `pg_dump failed (exit ${code}). ${stderr || ''}`.trim(),
        });
        return;
      }
      try {
        const stat = fs.statSync(filePath);
        resolve({ success: true, filePath, fileName, size: stat.size });
      } catch (e) {
        resolve({ success: true, filePath, fileName, size: null });
      }
    });
  });
}

/**
 * Create a PostgreSQL custom-format dump using pg_dump (produces *.dump).
 *
 * This is the recommended format for pgAdmin restore (uses pg_restore).
 * Requires pg_dump to be available in PATH.
 */
async function createDbCustomDump(localPath, storeName = null) {
  const dir = ensureBackupDir(localPath);
  if (!dir) {
    return { success: false, error: 'Invalid or unwritable backup path' };
  }

  const dumpDir = path.join(dir, 'db-dumps');
  try {
    fs.mkdirSync(dumpDir, { recursive: true });
  } catch (err) {
    return { success: false, error: `Could not create dump directory: ${err.message}` };
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const sanitized = sanitizeStoreNameForFilename(storeName);
  const fileName = sanitized
    ? `${sanitized}-db-backup-${timestamp}.dump`
    : `db-backup-${timestamp}.dump`;
  const filePath = path.join(dumpDir, fileName);

  const host = String(process.env.DB_HOST || 'localhost');
  const port = String(process.env.DB_PORT || '5432');
  const dbName = String(process.env.DB_NAME || 'newpos');
  const user = String(process.env.DB_USERNAME || 'postgres');
  const password = String(process.env.DB_PASSWORD || '');

  return await new Promise((resolve) => {
    const args = [
      '-h', host,
      '-p', port,
      '-U', user,
      '-F', 'c', // custom format (.dump)
      '--no-owner',
      '--no-privileges',
      '-f', filePath,
      dbName,
    ];

    const child = spawn('pg_dump', args, {
      env: { ...process.env, ...(password ? { PGPASSWORD: password } : {}) },
      windowsHide: true,
    });

    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d.toString(); });
    child.on('error', (err) => {
      resolve({
        success: false,
        error: `Failed to run pg_dump. Ensure PostgreSQL tools are installed and pg_dump is in PATH. ${err.message}`,
      });
    });
    child.on('close', (code) => {
      if (code !== 0) {
        resolve({
          success: false,
          error: `pg_dump failed (exit ${code}). ${stderr || ''}`.trim(),
        });
        return;
      }
      try {
        const stat = fs.statSync(filePath);
        resolve({ success: true, filePath, fileName, size: stat.size });
      } catch (e) {
        resolve({ success: true, filePath, fileName, size: null });
      }
    });
  });
}

/**
 * Delete backup files older than retentionDays in the given directory.
 * Returns number of files deleted.
 */
function cleanupOldBackups(localPath, retentionDays) {
  const dir = ensureBackupDir(localPath);
  if (!dir || retentionDays < 1) return 0;

  const now = Date.now();
  const maxAgeMs = retentionDays * 24 * 60 * 60 * 1000;
  let deleted = 0;

  try {
    const files = fs.readdirSync(dir);
    for (const file of files) {
      if (!file.includes('pos-backup-') || !file.endsWith('.json')) continue;
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      if (now - stat.mtimeMs > maxAgeMs) {
        fs.unlinkSync(fullPath);
        deleted++;
      }
    }
  } catch (err) {
    console.error('Backup: cleanup error:', err.message);
  }

  return deleted;
}

/**
 * List backup files in the given directory (name, size, date).
 * Returns [] if path invalid or not readable.
 * Matches both "pos-backup-*.json" and "StoreName-pos-backup-*.json".
 */
function listBackups(localPath) {
  const dir = ensureBackupDir(localPath);
  if (!dir) return [];

  try {
    const files = fs.readdirSync(dir);
    const list = [];
    for (const file of files) {
      if (!file.includes('pos-backup-') || !file.endsWith('.json')) continue;
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      list.push({
        name: file,
        size: stat.size,
        date: stat.mtime.toISOString()
      });
    }
    list.sort((a, b) => new Date(b.date) - new Date(a.date));
    return list;
  } catch (err) {
    console.error('Backup: list error:', err.message);
    return [];
  }
}

/**
 * Upload a file to Google Drive (optional).
 * Credentials can be passed in options (from settings) or read from env.
 * Returns { success, fileId?, error? }.
 */
async function uploadToGoogleDrive(filePath, folderId, options = {}) {
  const clientId = String(options.clientId ?? process.env.GOOGLE_DRIVE_CLIENT_ID ?? '').trim();
  const clientSecret = String(options.clientSecret ?? process.env.GOOGLE_DRIVE_CLIENT_SECRET ?? '').trim();
  const refreshToken = String(options.refreshToken ?? process.env.GOOGLE_DRIVE_REFRESH_TOKEN ?? '').trim();

  if (!clientId || !clientSecret || !refreshToken) {
    return { success: false, error: 'Google Drive credentials not configured. Enter Client ID, Client Secret, and Refresh Token in Settings > Backup, then click Commit Changes (F10) to save before running backup.' };
  }

  try {
    let google;
    try {
      google = require('googleapis').google;
    } catch (e) {
      return { success: false, error: 'googleapis package not installed. Run: npm install googleapis' };
    }
    // Must match how the refresh token was obtained (OAuth Playground uses this redirect)
    const redirectUri = 'https://developers.google.com/oauthplayground';
    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
    oauth2Client.setCredentials({ refresh_token: refreshToken });

    // Force token refresh first; if credentials are wrong we get a clear error
    await oauth2Client.getAccessToken().catch((tokenErr) => {
      const body = tokenErr.response && tokenErr.response.data;
      const msg = body && (body.error_description || body.error);
      throw new Error(msg || tokenErr.message);
    });

    const drive = google.drive({ version: 'v3', auth: oauth2Client });
    const fileName = path.basename(filePath);
    const fileMetadata = {
      name: fileName,
      ...(folderId && folderId.trim() ? { parents: [folderId.trim()] } : {})
    };
    const media = {
      mimeType: 'application/json',
      body: require('fs').createReadStream(filePath)
    };

    const res = await drive.files.create({
      requestBody: fileMetadata,
      media,
      fields: 'id'
    });

    return { success: true, fileId: res.data.id };
  } catch (err) {
    const body = err.response && err.response.data;
    const rawDetail = body && (body.error_description || body.error);
    const detail = typeof rawDetail === 'string' ? rawDetail : (rawDetail && JSON.stringify(rawDetail)) || err.message;
    const message = detail ? `${err.message || 'Error'}: ${detail}` : (err.message || 'Unknown error');
    console.error('Backup: Google Drive upload error:', message);
    return { success: false, error: message };
  }
}

/**
 * Upload a file to Cloudflare R2 (S3-compatible).
 * Returns { success, key?, error? }.
 */
async function uploadToR2(filePath, options = {}) {
  const accountId = String(options.accountId ?? '').trim();
  const accessKeyId = String(options.accessKeyId ?? '').trim();
  const secretAccessKey = String(options.secretAccessKey ?? '').trim();
  const bucket = String(options.bucket ?? '').trim();
  const prefix = String(options.prefix ?? 'pos-backups').trim().replace(/^\/+|\/+$/g, '');

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return { success: false, error: 'R2 is not configured. Enter Account ID, Access Key ID, Secret, and Bucket.' };
  }

  const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
  const key = `${prefix}/${path.basename(filePath)}`;

  try {
    const s3 = new AWS.S3({
      endpoint,
      region: 'auto',
      credentials: { accessKeyId, secretAccessKey },
      signatureVersion: 'v4',
      s3ForcePathStyle: true,
    });

    const body = fs.readFileSync(filePath);
    await s3.upload({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: 'application/octet-stream',
    }).promise();

    return { success: true, key };
  } catch (err) {
    const msg = err?.message || String(err);
    console.error('Backup: R2 upload error:', msg);
    return { success: false, error: msg };
  }
}

/**
 * Local calendar date (YYYY-MM-DD) when we last completed a scheduled backup successfully.
 * Previous bug: storing only "HH:MM" in lastScheduledRunKey made every future day at that time
 * look like "already ran" (same key), so automatic backup never ran again after the first day.
 */
let lastScheduledBackupDate = null;

function todayLocalDateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Run scheduled backup if enabled and current time matches settings.
 * Call this every minute from server. Requires Setting model (loaded after DB connect).
 */
async function runScheduledBackupIfDue() {
  try {
    const { Setting } = require('../models');
    const rows = await Setting.findAll();
    const settings = {};
    rows.forEach((s) => { settings[s.key] = s.value; });

    const enabled = settings.backupEnabled === true || settings.backupEnabled === 'true';
    if (!enabled || !(settings.backupLocalPath || '').trim()) return;

    const scheduleTime = (settings.backupScheduleTime || '02:00').trim();
    const parts = scheduleTime.split(':');
    const h = String(Math.min(23, Math.max(0, parseInt(parts[0], 10) || 0))).padStart(2, '0');
    const m = String(Math.min(59, Math.max(0, parseInt(parts[1], 10) || 0))).padStart(2, '0');
    const now = new Date();
    const currentKey = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const targetKey = `${h}:${m}`;
    if (currentKey !== targetKey) return;

    const todayKey = todayLocalDateKey(now);
    if (lastScheduledBackupDate === todayKey) return;

    const storeName = (settings.storeName || '').trim() || null;
    const result = await createBackup(settings.backupLocalPath, storeName);
    if (!result.success) {
      console.error('Scheduled backup failed:', result.error);
      return;
    }
    lastScheduledBackupDate = todayKey;
    const retentionDays = Math.max(1, parseInt(settings.backupRetentionDays, 10) || 7);
    cleanupOldBackups(settings.backupLocalPath, retentionDays);

    // Optional: DB .sql backup at the same scheduled time
    const dbSqlEnabled = settings.backupDbSqlEnabled === true || settings.backupDbSqlEnabled === 'true';
    if (dbSqlEnabled) {
      const dbRes = await createDbDump(settings.backupLocalPath, storeName);
      if (!dbRes.success) console.error('Scheduled DB SQL backup failed:', dbRes.error);
      else console.log('Scheduled DB SQL backup completed:', dbRes.fileName);
    }

    // Optional: DB .dump backup (custom format) at the same scheduled time
    const dbDumpEnabled = settings.backupDbDumpEnabled === true || settings.backupDbDumpEnabled === 'true';
    if (dbDumpEnabled) {
      const dbRes = await createDbCustomDump(settings.backupLocalPath, storeName);
      if (!dbRes.success) console.error('Scheduled DB DUMP backup failed:', dbRes.error);
      else console.log('Scheduled DB DUMP backup completed:', dbRes.fileName);
    }

    if (settings.backupToGoogleDrive && result.filePath) {
      const folderId = (settings.backupGoogleDriveFolderId || process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim();
      const driveOptions = {
        clientId: settings.backupGoogleDriveClientId,
        clientSecret: settings.backupGoogleDriveClientSecret,
        refreshToken: settings.backupGoogleDriveRefreshToken
      };
      const dr = await uploadToGoogleDrive(result.filePath, folderId || undefined, driveOptions);
      if (!dr.success) console.error('Scheduled backup Google Drive upload failed:', dr.error);
    }

    // Optional: upload JSON backup to Cloudflare R2
    const r2Enabled = settings.backupToR2 === true || settings.backupToR2 === 'true';
    if (r2Enabled && result.filePath) {
      const r2Res = await uploadToR2(result.filePath, {
        accountId: settings.backupR2AccountId,
        accessKeyId: settings.backupR2AccessKeyId,
        secretAccessKey: settings.backupR2SecretAccessKey,
        bucket: settings.backupR2Bucket,
        prefix: settings.backupR2Prefix || 'pos-backups',
      });
      if (!r2Res.success) console.error('Scheduled backup R2 upload failed:', r2Res.error);
      else console.log('Scheduled backup uploaded to R2:', r2Res.key);
    }

    console.log('Scheduled backup completed:', result.fileName);
  } catch (err) {
    console.error('Scheduled backup error:', err.message);
  }
}

/**
 * Insert order for restore (parents before children, respects FKs).
 * Any table in backup not listed here is appended after.
 */
const RESTORE_TABLE_ORDER = [
  'settings',
  'users',
  'categories',
  'units',
  'unit_conversions',
  'warehouses',
  'products',
  'batches',
  'inventory',
  'suppliers',
  'grns',
  'grn_items',
  'sales',
  'sale_items',
  'stock_adjustments',
  'returns',
  'return_items',
  'dummy_transactions',
  'warehouse_stock',
  'customers'
];

/**
 * Restore database from a backup JSON object.
 * Expects { _tables: { tableName: [rows] } }. Truncates tables then inserts in order.
 * Returns { success, message, error }.
 */
async function restoreFromBackup(backupData) {
  if (!backupData || typeof backupData !== 'object' || !backupData._tables) {
    return { success: false, error: 'Invalid backup format: missing _tables' };
  }

  const tables = backupData._tables;
  const tableNames = Object.keys(tables);
  if (tableNames.length === 0) {
    return { success: false, error: 'Backup contains no tables' };
  }

  const ordered = [];
  for (const t of RESTORE_TABLE_ORDER) {
    if (tableNames.includes(t)) ordered.push(t);
  }
  for (const t of tableNames) {
    if (!ordered.includes(t)) ordered.push(t);
  }

  const transaction = await sequelize.transaction();
  try {
    // Truncate all backup tables (CASCADE to handle FKs)
    const quoted = ordered.map((t) => `"${t}"`).join(', ');
    await sequelize.query(
      `TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`,
      { transaction, type: QueryTypes.RAW }
    );

    for (const tableName of ordered) {
      const rows = tables[tableName];
      if (!Array.isArray(rows) || rows.length === 0) continue;

      const columns = Object.keys(rows[0]);
      if (columns.length === 0) continue;

      const colList = columns.map((c) => `"${c}"`).join(', ');
      const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
      const sql = `INSERT INTO "${tableName}" (${colList}) VALUES (${placeholders})`;

      for (const row of rows) {
        const values = columns.map((col) => row[col]);
        await sequelize.query(sql, {
          transaction,
          replacements: values,
          type: QueryTypes.RAW
        });
      }
    }

    await transaction.commit();
    return { success: true, message: 'Database restored successfully' };
  } catch (err) {
    await transaction.rollback();
    console.error('Restore error:', err.message);
    return { success: false, error: err.message };
  }
}

module.exports = {
  createBackup,
  createDbDump,
  createDbCustomDump,
  cleanupOldBackups,
  listBackups,
  uploadToGoogleDrive,
  uploadToR2,
  runScheduledBackupIfDue,
  ensureBackupDir,
  restoreFromBackup
};
