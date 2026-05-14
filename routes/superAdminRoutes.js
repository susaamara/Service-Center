const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const requireSuperAdmin = require('../middleware/requireSuperAdmin');
const { Setting } = require('../models');

const AVAILABLE_CLIENT_MODULES = [
  { id: 'sales', label: 'Sales' },
  { id: 'purchase', label: 'Purchase' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'productPro', label: 'Product Pro' },
  { id: 'usersCustomers', label: 'Users / Customers' },
  { id: 'reportsAnalytics', label: 'Reports & Analytics' },
  { id: 'backupSync', label: 'Backup & Sync' },
];

async function getSettingValue(key) {
  const row = await Setting.findOne({ where: { key } });
  return row ? row.value : null;
}

async function upsertSetting(key, value) {
  const safeValue = value === null ? '' : value;
  const valueType = typeof safeValue;
  const [setting, created] = await Setting.findOrCreate({
    where: { key },
    defaults: { key, value: safeValue, valueType },
  });
  if (!created) {
    await setting.update({ value: safeValue, valueType });
  }
}

// GET /api/super-admin/modules
router.get('/modules', auth, requireSuperAdmin, async (req, res) => {
  try {
    const enabled = await getSettingValue('enabledClientModules');
    const uiLabels = await getSettingValue('uiLabels');
    const uiVisibility = await getSettingValue('uiVisibility');
    res.json({
      success: true,
      data: {
        enabledClientModules: Array.isArray(enabled) ? enabled : [],
        availableClientModules: AVAILABLE_CLIENT_MODULES,
        uiLabels: uiLabels && typeof uiLabels === 'object' ? uiLabels : {},
        uiVisibility: uiVisibility && typeof uiVisibility === 'object' ? uiVisibility : {},
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/super-admin/modules  { enabledClientModules: string[] }
router.post('/modules', auth, requireSuperAdmin, async (req, res) => {
  try {
    const enabledClientModules = req.body && req.body.enabledClientModules;
    if (!Array.isArray(enabledClientModules)) {
      return res.status(400).json({ success: false, message: 'enabledClientModules must be an array' });
    }
    const allowedIds = new Set(AVAILABLE_CLIENT_MODULES.map((m) => m.id));
    const cleaned = enabledClientModules
      .map((x) => String(x || '').trim())
      .filter((x) => x && allowedIds.has(x));

    await upsertSetting('enabledClientModules', cleaned);

    // Optional: UI label overrides
    const uiLabels = req.body && req.body.uiLabels;
    if (uiLabels !== undefined) {
      if (!uiLabels || typeof uiLabels !== 'object' || Array.isArray(uiLabels)) {
        return res.status(400).json({ success: false, message: 'uiLabels must be an object' });
      }
      await upsertSetting('uiLabels', uiLabels);
    }

    const uiVisibility = req.body && req.body.uiVisibility;
    if (uiVisibility !== undefined) {
      if (!uiVisibility || typeof uiVisibility !== 'object' || Array.isArray(uiVisibility)) {
        return res.status(400).json({ success: false, message: 'uiVisibility must be an object' });
      }
      await upsertSetting('uiVisibility', uiVisibility);
    }

    return res.json({
      success: true,
      message: 'Modules updated',
      data: {
        enabledClientModules: cleaned,
        ...(uiLabels !== undefined ? { uiLabels } : {}),
        ...(uiVisibility !== undefined ? { uiVisibility } : {}),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;

