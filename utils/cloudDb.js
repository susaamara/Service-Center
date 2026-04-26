/**
 * Google Cloud Database sync: dual-write to a cloud PostgreSQL (e.g. Cloud SQL)
 * when enabled in settings. Local DB remains primary; cloud gets a copy of writes.
 */

const { Sequelize } = require('sequelize');
const { QueryTypes } = require('sequelize');

let cloudSequelizeCache = null;
let cloudSequelizeSettingsKey = null;

/**
 * Build config for cloud DB from settings object (key -> value).
 */
function getCloudConfig(settings) {
  const host = (settings.cloudDbHost || '').trim();
  const port = parseInt(settings.cloudDbPort, 10) || 5432;
  const database = (settings.cloudDbName || '').trim();
  const username = (settings.cloudDbUser || '').trim();
  const password = (settings.cloudDbPassword || '').trim();
  const useSsl = settings.cloudDbSsl === true || settings.cloudDbSsl === 'true';

  if (!host || !database || !username || !password) return null;

  return {
    host,
    port,
    database,
    username,
    password,
    dialect: 'postgres',
    logging: false,
    pool: { max: 3, min: 0, idle: 10000 },
    dialectOptions: useSsl ? { ssl: { require: true, rejectUnauthorized: false } } : {}
  };
}

/**
 * Get a Sequelize instance for the cloud DB. Returns null if disabled or invalid.
 * Cached per settings fingerprint so we don't reconnect on every write.
 */
async function getCloudSequelize(settings) {
  if (!settings || !settings.cloudDbEnabled || settings.cloudDbEnabled === 'false') return null;

  const config = getCloudConfig(settings);
  if (!config) return null;

  const key = `${config.host}:${config.port}:${config.database}`;
  if (cloudSequelizeCache && cloudSequelizeSettingsKey === key) {
    try {
      await cloudSequelizeCache.authenticate();
      return cloudSequelizeCache;
    } catch (_) {
      cloudSequelizeCache = null;
      cloudSequelizeSettingsKey = null;
    }
  }

  try {
    const seq = new Sequelize(config);
    await seq.authenticate();
    cloudSequelizeCache = seq;
    cloudSequelizeSettingsKey = key;
    return seq;
  } catch (err) {
    console.error('Cloud DB connection failed:', err.message);
    return null;
  }
}

/**
 * Clear cached cloud connection (e.g. after settings change).
 */
function clearCloudCache() {
  if (cloudSequelizeCache) {
    try {
      cloudSequelizeCache.close();
    } catch (_) {}
    cloudSequelizeCache = null;
    cloudSequelizeSettingsKey = null;
  }
}

/**
 * Replicate one row to cloud: INSERT, UPDATE, or DELETE.
 * Fire-and-forget; errors are logged only. Used from model hooks.
 */
async function replicateToCloud(instance, operation, getSettings) {
  if (!instance || !getSettings) return;
  const settings = await getSettings();
  const seq = await getCloudSequelize(settings);
  if (!seq) return;

  const tableName = instance.constructor.getTableName
    ? instance.constructor.getTableName()
    : (instance.constructor.tableName || instance.constructor.name);
  const data = instance.dataValues || {};
  const pk = instance.constructor.primaryKeyAttribute || 'id';

  try {
    if (operation === 'create') {
      const columns = Object.keys(data).filter((k) => data[k] !== undefined);
      if (columns.length === 0) return;
      const colList = columns.map((c) => `"${c}"`).join(', ');
      const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
      const conflictCol = typeof pk === 'string' ? `"${pk}"` : '"id"';
      const sql = `INSERT INTO "${tableName}" (${colList}) VALUES (${placeholders}) ON CONFLICT (${conflictCol}) DO NOTHING`;
      const values = columns.map((c) => data[c]);
      await seq.query(sql, { type: QueryTypes.RAW, replacements: values });
    } else if (operation === 'update') {
      const changed = instance._previousDataValues ? Object.keys(data).filter((k) => data[k] !== instance._previousDataValues[k]) : Object.keys(data);
      if (changed.length === 0) return;
      const setClause = changed.map((c, i) => `"${c}" = $${i + 1}`).join(', ');
      const values = changed.map((c) => data[c]);
      const pkVal = data[pk];
      if (pkVal === undefined) return;
      values.push(pkVal);
      const sql = `UPDATE "${tableName}" SET ${setClause} WHERE "${pk}" = $${values.length}`;
      await seq.query(sql, { type: QueryTypes.RAW, replacements: values });
    } else if (operation === 'destroy') {
      const pkVal = data[pk];
      if (pkVal === undefined) return;
      await seq.query(`DELETE FROM "${tableName}" WHERE "${pk}" = :pkVal`, {
        type: QueryTypes.RAW,
        replacements: { pkVal }
      });
    }
  } catch (err) {
    console.error(`Cloud sync (${tableName} ${operation}):`, err.message);
  }
}

/**
 * Run replication in background so it doesn't block the request.
 */
function replicateToCloudAsync(instance, operation, getSettings) {
  setImmediate(() => {
    replicateToCloud(instance, operation, getSettings).catch((e) =>
      console.error('Cloud replicate error:', e.message)
    );
  });
}

/**
 * Create tables on cloud DB in dependency order (same as backup restore).
 * Uses local model definitions. Idempotent: skips if table exists.
 */
const SCHEMA_TABLE_ORDER = [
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

async function syncSchemaToCloud(getSettings) {
  const settings = await getSettings();
  const seq = await getCloudSequelize(settings);
  if (!seq) return { success: false, error: 'Cloud DB not configured or connection failed' };

  const models = require('../models');
  const modelList = [
    models.Setting,
    models.User,
    models.Category,
    models.Unit,
    models.UnitConversion,
    models.Warehouse,
    models.Product,
    models.Batch,
    models.Inventory,
    models.Supplier,
    models.GRN,
    models.GRNItem,
    models.Sale,
    models.SaleItem,
    models.StockAdjustment,
    models.Return,
    models.ReturnItem,
    models.DummyTransaction,
    models.WarehouseStock,
    models.Customer
  ].filter(Boolean);

  try {
    const qi = seq.getQueryInterface();
    for (const Model of modelList) {
      const tableName = Model.getTableName ? Model.getTableName() : Model.tableName;
      if (!tableName) continue;
      try {
        await qi.createTable(tableName, Model.rawAttributes, {});
      } catch (err) {
        if (!err.message || !err.message.includes('already exists')) throw err;
      }
    }
    return { success: true, message: 'Schema synced to cloud' };
  } catch (err) {
    console.error('Cloud schema sync error:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Test cloud connection and return success/error.
 */
async function testCloudConnection(getSettings) {
  const settings = await getSettings();
  const config = getCloudConfig(settings);
  if (!config) return { success: false, error: 'Cloud DB settings incomplete (host, database, user, password required)' };
  try {
    const seq = new Sequelize(config);
    await seq.authenticate();
    await seq.close();
    return { success: true, message: 'Connection successful' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Register Sequelize hooks on all models to replicate creates/updates/destroys to cloud.
 * Call this once after DB connect. getSettings must return a Promise<object> of key-value settings.
 */
function registerCloudReplicationHooks(getSettings) {
  if (!getSettings || typeof getSettings !== 'function') return;

  const models = require('../models');
  const modelList = [
    models.Setting,
    models.User,
    models.Category,
    models.Unit,
    models.UnitConversion,
    models.Warehouse,
    models.Product,
    models.Batch,
    models.Inventory,
    models.Supplier,
    models.GRN,
    models.GRNItem,
    models.Sale,
    models.SaleItem,
    models.StockAdjustment,
    models.Return,
    models.ReturnItem,
    models.DummyTransaction,
    models.WarehouseStock,
    models.Customer
  ].filter(Boolean);

  modelList.forEach((Model) => {
    if (!Model || typeof Model.addHook !== 'function') return;
    Model.addHook('afterCreate', (instance) => {
      replicateToCloudAsync(instance, 'create', getSettings);
    });
    Model.addHook('afterUpdate', (instance) => {
      replicateToCloudAsync(instance, 'update', getSettings);
    });
    Model.addHook('afterDestroy', (instance) => {
      replicateToCloudAsync(instance, 'destroy', getSettings);
    });
  });
}

module.exports = {
  getCloudSequelize,
  getCloudConfig,
  clearCloudCache,
  replicateToCloud,
  replicateToCloudAsync,
  syncSchemaToCloud,
  testCloudConnection,
  registerCloudReplicationHooks
};
