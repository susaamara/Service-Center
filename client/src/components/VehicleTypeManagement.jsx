import React, { useEffect, useMemo, useState } from 'react';
import { get, post, put, del } from '../utils/api';
import GlassCard from './common/GlassCard';
import { useSettings } from '../context/SettingsContext';

export default function VehicleTypeManagement() {
  const { settings } = useSettings();
  const uiLabels = settings?.uiLabels && typeof settings.uiLabels === 'object' ? settings.uiLabels : {};
  const uiVisibility = settings?.uiVisibility && typeof settings.uiVisibility === 'object' ? settings.uiVisibility : {};
  const showDefaultServiceKm = uiVisibility?.masters?.defaultServiceKm !== false;
  const showNextServiceMonths = uiVisibility?.masters?.nextServiceMonths !== false;
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [editing, setEditing] = useState(null); // row or null
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', icon: '', defaultServiceKm: '', nextServiceMonths: '' });

  const suggestIcon = (name) => {
    const n = String(name || '').trim().toLowerCase();
    if (!n) return '';
    if (/(bike|motor|scooter)/i.test(n)) return '🏍️';
    if (/(car|cab|taxi)/i.test(n)) return '🚗';
    if (/(van)/i.test(n)) return '🚐';
    if (/(bus|coach)/i.test(n)) return '🚌';
    if (/(truck|lorry)/i.test(n)) return '🚚';
    if (/(three|3|tuk|auto)/i.test(n)) return '🛺';
    return '🚘';
  };

  const ICON_OPTIONS = useMemo(() => ([
    // Vehicles
    '🏍️', '🛵', '🚲', '🚗', '🚕', '🚙', '🚘', '🚐', '🚚', '🚛', '🚌', '🚎', '🛺', '🚜',
    // Service / engine
    '🛠️', '🔧', '⚙️', '🧰', '⛽', '🛢️', '🧪', '🔋', '💡', '🧯', '🚦',
    // Engine icon requested
    '🧰', '🔩'
  ]), []);

  // Auto-fill icon based on name (only if icon empty)
  useEffect(() => {
    const iconTrim = String(form.icon || '').trim();
    if (iconTrim) return;
    const s = suggestIcon(form.name);
    if (s) setForm((prev) => ({ ...prev, icon: s }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.name]);

  const load = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await get(`/vehicle-types${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`);
      if (res?.success && Array.isArray(res.data)) setList(res.data);
      else setList([]);
    } catch (e) {
      setError(e?.message || 'Failed to load vehicle types');
      setList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => load(), 250);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', icon: '', defaultServiceKm: '', nextServiceMonths: '' });
    setShowForm(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      name: row?.name || '',
      icon: row?.icon || '',
      defaultServiceKm: row?.defaultServiceKm ?? row?.default_service_km ?? '',
      nextServiceMonths: row?.nextServiceMonths ?? row?.next_service_months ?? ''
    });
    setShowForm(true);
  };

  const save = async () => {
    const autoIcon = String(form.icon || '').trim() || suggestIcon(form.name) || null;
    const payload = {
      name: String(form.name || '').trim(),
      icon: autoIcon,
      defaultServiceKm: form.defaultServiceKm === '' ? null : Number(form.defaultServiceKm),
      nextServiceMonths: form.nextServiceMonths === '' ? null : Number(form.nextServiceMonths)
    };
    if (!payload.name) {
      alert('Name is required');
      return;
    }
    const res = editing?.id
      ? await put(`/vehicle-types/${editing.id}`, payload)
      : await post('/vehicle-types', payload);
    if (!res?.success) {
      alert(res?.message || 'Save failed');
      return;
    }
    setShowForm(false);
    setEditing(null);
    setForm({ name: '', icon: '', defaultServiceKm: '', nextServiceMonths: '' });
    load();
  };

  const remove = async (row) => {
    if (!row?.id) return;
    if (!window.confirm('Delete this vehicle type?')) return;
    const res = await del(`/vehicle-types/${row.id}`);
    if (!res?.success) alert(res?.message || 'Delete failed');
    load();
  };

  const rows = useMemo(() => list || [], [list]);

  const displayIcon = (row) => {
    const icon = String(row?.icon || '').trim();
    const name = String(row?.name || '').trim();
    if (!icon) return suggestIcon(name) || '—';
    // If icon accidentally saved as the name (e.g. "bike"), show suggested icon
    if (name && icon.toLowerCase() === name.toLowerCase()) return suggestIcon(name) || '—';
    return icon;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', height: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>{uiLabels.vehicleTypesTitle || 'Vehicle Types'}</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border-light)', minWidth: 220 }}
          />
          <button className="btn btn-secondary" onClick={load}>Refresh</button>
          <button className="btn btn-primary" onClick={openAdd}>+ Add Vehicle Type</button>
        </div>
      </div>

      <GlassCard style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
        <div className="glass-panel" style={{ padding: '1rem', borderBottom: '1px solid var(--glass-border)', borderRadius: '16px 16px 0 0', fontWeight: 'bold', color: 'var(--text-muted)' }}>
          {(uiLabels.vehicleType || 'Vehicle type')} list ({rows.length})
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>Loading...</div>
        ) : error ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--danger)' }}>{error}</div>
        ) : rows.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>No vehicle types yet.</div>
        ) : (
          <div style={{ overflow: 'auto', flex: 1, minHeight: 0 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr className="glass-panel" style={{ borderBottom: '1px solid var(--glass-border)', position: 'sticky', top: 0, background: 'var(--glass-bg)', zIndex: 10, color: 'var(--text-muted)' }}>
                  <th style={{ textAlign: 'left', padding: 12, fontSize: 14, fontWeight: 600 }}>Icon</th>
                  <th style={{ textAlign: 'left', padding: 12, fontSize: 14, fontWeight: 600 }}>Name</th>
                  {showDefaultServiceKm && <th style={{ textAlign: 'right', padding: 12, fontSize: 14, fontWeight: 600 }}>{uiLabels.defaultServiceKm || 'Default service KM'}</th>}
                  {showNextServiceMonths && <th style={{ textAlign: 'right', padding: 12, fontSize: 14, fontWeight: 600 }}>{uiLabels.nextServiceMonths || 'Next service months'}</th>}
                  <th style={{ textAlign: 'center', padding: 12, fontSize: 14, fontWeight: 600 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="inventory-row" style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                    <td style={{ padding: 12, fontSize: 22 }}>{displayIcon(row)}</td>
                    <td style={{ padding: 12, fontWeight: 700 }}>{row.name}</td>
                    {showDefaultServiceKm && <td style={{ padding: 12, textAlign: 'right' }}>{row.defaultServiceKm ?? '—'}</td>}
                    {showNextServiceMonths && <td style={{ padding: 12, textAlign: 'right' }}>{row.nextServiceMonths ?? '—'}</td>}
                    <td style={{ padding: 12, textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
                        <button className="btn btn-sm btn-outline-primary" onClick={() => openEdit(row)}>Edit</button>
                        <button className="btn btn-sm btn-outline-danger" onClick={() => remove(row)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div className="modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520, width: '92%', background: 'var(--bg-card)', color: 'var(--text-main)', border: '1px solid var(--border-light)', borderRadius: 12, padding: 24, boxShadow: 'var(--shadow-lg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0 }}>{editing ? 'Edit Vehicle Type' : 'Add Vehicle Type'}</h3>
              <button onClick={() => setShowForm(false)} style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: 'var(--text-muted)' }}>×</button>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              <div>
                <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 700 }}>Name *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-light)', background: 'var(--bg-main)', color: 'var(--text-main)', borderRadius: 8 }} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 700 }}>Icon (emoji)</label>
                <input value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} placeholder="🚗" style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-light)', background: 'var(--bg-main)', color: 'var(--text-main)', borderRadius: 8 }} />
                <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {ICON_OPTIONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, icon: ic }))}
                      title="Select icon"
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        border: String(form.icon || '').trim() === ic ? '2px solid var(--primary)' : '1px solid var(--border-light)',
                        background: 'var(--bg-main)',
                        cursor: 'pointer',
                        fontSize: 20,
                        lineHeight: '38px',
                        textAlign: 'center'
                      }}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 700 }}>Default service KM</label>
                <input type="number" min="0" value={form.defaultServiceKm} onChange={(e) => setForm({ ...form, defaultServiceKm: e.target.value })} placeholder="5000" style={{ width: '100%', padding: '10px 12px', border: '1px solid #e5e7eb', borderRadius: 8 }} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 6, fontSize: 12, fontWeight: 700 }}>Next service months</label>
                <input type="number" min="0" value={form.nextServiceMonths} onChange={(e) => setForm({ ...form, nextServiceMonths: e.target.value })} placeholder="6" style={{ width: '100%', padding: '10px 12px', border: '1px solid #e5e7eb', borderRadius: 8 }} />
              </div>
            </div>
            <div style={{ marginTop: 18, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={save}>{editing ? 'Save' : 'Add'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

