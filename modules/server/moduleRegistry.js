const enabledDefaults = require('./enabledModules');

function parseEnabledFromEnv() {
  const raw = process.env.MODULES_ENABLED;
  if (!raw || !String(raw).trim()) return null;
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function isEnabled(id, enabledList) {
  return enabledList.includes(id);
}

/**
 * Returns enabled backend modules.
 *
 * Each module exports:
 * - id: string
 * - mountPath: string (Express mount path)
 * - router: Express router
 */
function getEnabledBackendModules() {
  const enabledList = parseEnabledFromEnv() || enabledDefaults;

  const all = [
    require('../sales/server'),
    require('../purchase/server'),
    require('../inventory/server'),
    require('../users/server'),
    require('../customers/server'),
    require('../reports/server'),
    require('../backupSync/server'),
  ];

  return all.filter((m) => m && m.id && isEnabled(m.id, enabledList));
}

module.exports = {
  getEnabledBackendModules,
};

