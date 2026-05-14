import { DEFAULT_ENABLED_MODULES } from './enabledModules';

const parseEnabledFromEnv = () => {
  const raw = process.env.REACT_APP_MODULES_ENABLED;
  if (!raw || !String(raw).trim()) return null;
  return String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

const isEnabled = (id, enabledList) => enabledList.includes(id);

export const getEnabledClientModules = (enabledOverride) => {
  const enabledList = Array.isArray(enabledOverride) && enabledOverride.length
    ? enabledOverride
    : (parseEnabledFromEnv() || DEFAULT_ENABLED_MODULES);

  const all = [
    require('./sales').default,
    require('./purchase').default,
    require('./inventory').default,
    require('./productPro').default,
    require('./usersCustomers').default,
    require('./reportsAnalytics').default,
    require('./backupSync').default,
  ];

  return all.filter((m) => m && m.id && isEnabled(m.id, enabledList));
};

