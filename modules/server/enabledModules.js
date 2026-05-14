/**
 * Backend module enable list.
 *
 * If `process.env.MODULES_ENABLED` is set, it overrides this list.
 */
module.exports = [
  'sales',
  'purchase',
  'inventory',
  'users',
  'customers',
  'reports',
  'backupSync',
];

