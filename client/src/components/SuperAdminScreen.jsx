import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { get, post } from '../utils/api';

const DEFAULT_AVAILABLE_CLIENT_MODULES = [
  { id: 'sales', label: 'Sales' },
  { id: 'purchase', label: 'Purchase' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'productPro', label: 'Product Pro' },
  { id: 'usersCustomers', label: 'Users / Customers' },
  { id: 'reportsAnalytics', label: 'Reports & Analytics' },
  { id: 'backupSync', label: 'Backup & Sync' },
];

const SuperAdminScreen = () => {
  const { isSuperAdmin } = useAuth();
  const { settings, updateSetting } = useSettings();
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState([]);
  const [selected, setSelected] = useState(() => new Set());
  const [uiLabels, setUiLabels] = useState({});
  const [uiVisibility, setUiVisibility] = useState({});
  const [loadWarning, setLoadWarning] = useState('');

  const enabledFromSettings = useMemo(() => (
    Array.isArray(settings?.enabledClientModules) ? settings.enabledClientModules : []
  ), [settings?.enabledClientModules]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadWarning('');
    try {
      const res = await get('/super-admin/modules');
      if (res.success) {
        const enabled = Array.isArray(res.data?.enabledClientModules) ? res.data.enabledClientModules : [];
        const avail = Array.isArray(res.data?.availableClientModules) ? res.data.availableClientModules : [];
        const labels = res.data?.uiLabels && typeof res.data.uiLabels === 'object' ? res.data.uiLabels : {};
        const vis = res.data?.uiVisibility && typeof res.data.uiVisibility === 'object' ? res.data.uiVisibility : {};
        setAvailable(avail.length ? avail : DEFAULT_AVAILABLE_CLIENT_MODULES);
        setSelected(new Set(enabled));
        setUiLabels(labels);
        setUiVisibility(vis);
      } else {
        setAvailable(DEFAULT_AVAILABLE_CLIENT_MODULES);
        setSelected(new Set(enabledFromSettings));
        setUiLabels(settings?.uiLabels && typeof settings.uiLabels === 'object' ? settings.uiLabels : {});
        setUiVisibility(settings?.uiVisibility && typeof settings.uiVisibility === 'object' ? settings.uiVisibility : {});
        setLoadWarning(res.message || 'Could not load module list from server. Showing default list.');
      }
    } catch (e) {
      setAvailable(DEFAULT_AVAILABLE_CLIENT_MODULES);
      setSelected(new Set(enabledFromSettings));
      setUiLabels(settings?.uiLabels && typeof settings.uiLabels === 'object' ? settings.uiLabels : {});
      setUiVisibility(settings?.uiVisibility && typeof settings.uiVisibility === 'object' ? settings.uiVisibility : {});
      setLoadWarning('Could not load module list from server. Showing default list.');
    } finally {
      setLoading(false);
    }
  }, [enabledFromSettings, settings?.uiLabels, settings?.uiVisibility]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    load();
  }, [isSuperAdmin, load]);

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const save = useCallback(async () => {
    const enabledClientModules = Array.from(selected);
    const res = await post('/super-admin/modules', { enabledClientModules, uiLabels, uiVisibility });
    if (!res.success) {
      alert(res.message || 'Failed to save');
      return;
    }
    // Keep local settings in sync so App.jsx updates nav/routes without a full reload
    updateSetting('enabledClientModules', enabledClientModules);
    updateSetting('uiLabels', uiLabels);
    updateSetting('uiVisibility', uiVisibility);
    alert('Modules updated. Refresh the page if you are currently inside a disabled module.');
  }, [selected, updateSetting, uiLabels, uiVisibility]);

  if (!isSuperAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 64px)', backgroundColor: 'var(--bg-main)', overflow: 'hidden' }}>
      <div style={{ flex: 1, overflowY: 'auto', padding: '2rem', minHeight: 0 }}>
        <div style={{ maxWidth: 900 }}>
          <h2 style={{ marginTop: 0, marginBottom: '1rem' }}>Super Admin</h2>
          <p style={{ marginTop: 0, color: 'var(--text-muted)', fontWeight: 600 }}>
            Enable/disable modules for the frontend menu and routes.
          </p>

          <div style={{ padding: '1.25rem', background: 'var(--bg-card)', border: '1px solid var(--border-light)', borderRadius: 'var(--radius-lg)' }}>
            <h3 style={{ marginTop: 0, marginBottom: '0.75rem' }}>Modules</h3>
            {!!loadWarning && (
              <div style={{ marginBottom: '0.75rem', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-main)', color: 'var(--text-muted)', fontWeight: 700, fontSize: 13 }}>
                {loadWarning}
              </div>
            )}
            {loading ? (
              <div style={{ color: 'var(--text-muted)' }}>Loading…</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                {available.map((m) => (
                  <label key={m.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', background: 'var(--bg-main)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={selected.has(m.id)}
                      onChange={() => toggle(m.id)}
                      style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
                    />
                    <span style={{ fontWeight: 700 }}>{m.label}</span>
                    <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-muted)' }}>{m.id}</span>
                  </label>
                ))}
              </div>
            )}

            <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border-light)' }}>
              <h3 style={{ marginTop: 0, marginBottom: '0.75rem' }}>Custom Labels</h3>
              <p style={{ marginTop: 0, color: 'var(--text-muted)', fontWeight: 600, fontSize: 13 }}>
                Change field names in Sales screen and Vehicle master.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {[
                  ['vehicleNumber', 'Vehicle number'],
                  ['vehicleType', 'Vehicle type'],
                  ['currentKm', 'Current KM'],
                  ['nextServiceDate', 'Next service date'],
                  ['nextServiceKm', 'Next service KM'],
                  ['vehicleTypesTitle', 'Vehicle Types (master title)'],
                  ['defaultServiceKm', 'Default service KM (master)'],
                  ['nextServiceMonths', 'Next service months (master)'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 6 }}>{label}</div>
                    <input
                      type="text"
                      value={(uiLabels && uiLabels[key]) || ''}
                      onChange={(e) => setUiLabels((prev) => ({ ...(prev || {}), [key]: e.target.value }))}
                      placeholder={label}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-main)', color: 'var(--text-main)' }}
                    />
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-muted)' }}>
                Leave empty to use default labels.
              </div>
            </div>

            <div style={{ marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid var(--border-light)' }}>
              <h3 style={{ marginTop: 0, marginBottom: '0.75rem' }}>Hide / Show Fields</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {[
                  ['sales.vehicleType', 'Sales: Vehicle type'],
                  ['sales.vehicleNumber', 'Sales: Vehicle number'],
                  ['sales.currentKm', 'Sales: Current KM'],
                  ['sales.unit', 'Sales: Unit (UOM)'],
                  ['payment.nextServiceDate', 'Payment: Next service date'],
                  ['payment.nextServiceKm', 'Payment: Next service KM'],
                  ['masters.defaultServiceKm', 'Vehicle master: Default service KM'],
                  ['masters.nextServiceMonths', 'Vehicle master: Next service months'],
                ].map(([path, label]) => {
                  const [group, key] = String(path).split('.');
                  const checked = uiVisibility?.[group]?.[key] !== false; // default show
                  return (
                    <label key={path} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-light)', background: 'var(--bg-main)', cursor: 'pointer', fontWeight: 800 }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setUiVisibility((prev) => ({
                            ...(prev || {}),
                            [group]: {
                              ...((prev && prev[group]) || {}),
                              [key]: next,
                            },
                          }));
                        }}
                        style={{ width: 18, height: 18, accentColor: 'var(--primary)' }}
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={load}
                style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-light)', background: 'var(--bg-main)', color: 'var(--text-main)', fontWeight: 700, cursor: 'pointer' }}
              >
                Reload
              </button>
              <button
                type="button"
                onClick={save}
                style={{ padding: '0.75rem 1.25rem', borderRadius: 'var(--radius-md)', border: 'none', background: 'var(--primary)', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SuperAdminScreen;

