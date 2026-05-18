import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { db } from '../db/database';
import { changePasswordApi, updateProfileApi } from '../api/auth.js';
import { hashPassword, isStrongPassword, verifyPassword } from '../utils/security';

import { Save, Sun, Moon, Store, Eye, EyeOff, Camera, Trash2 } from 'lucide-react';

const shouldUseLocalFallback = (error) =>
  !navigator.onLine || !error?.response || error.response.status === 404 || error.response.status >= 500;

export default function SettingsPage() {
  const { settings, saveSetting, darkMode, toggleDarkMode, notify } = useApp();
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({ chemist_name: '', chemist_address: '', chemist_phone: '', chemist_email: '', receipt_footer: '', low_stock_threshold: 10 });
  const [pwdForm, setPwdForm] = useState({ current: '', newPwd: '', confirm: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [tab, setTab] = useState('business');

  useEffect(() => {
    setForm({
      chemist_name: settings?.chemist_name || '',
      chemist_address: settings?.chemist_address || '',
      chemist_phone: settings?.chemist_phone || '',
      chemist_email: settings?.chemist_email || '',
      receipt_footer: settings?.receipt_footer || '',
      low_stock_threshold: settings?.low_stock_threshold || 10,
    });
  }, [settings]);

  const saveBusinessSettings = async () => {
    setSaving(true);
    for (const [key, value] of Object.entries(form)) {
      await saveSetting(key, value);
    }
    notify('Settings saved!', 'success');
    setSaving(false);
  };

  const changePassword = async () => {
    if (!pwdForm.current || !pwdForm.newPwd || !pwdForm.confirm) {
      notify('Fill all password fields', 'error'); return;
    }
    if (pwdForm.newPwd !== pwdForm.confirm) { notify('Passwords do not match', 'error'); return; }
    if (!isStrongPassword(pwdForm.newPwd)) { notify('Password must be at least 8 characters', 'error'); return; }
    setSavingPwd(true);
    try {
      try {
        await changePasswordApi({ currentPassword: pwdForm.current, newPassword: pwdForm.newPwd });
      } catch (error) {
        if (!shouldUseLocalFallback(error)) throw error;
        const dbUser = await db.users.get(user.id);
        const currentOk = await verifyPassword(pwdForm.current, dbUser);
        if (!dbUser || (!currentOk && dbUser.password !== pwdForm.current)) {
          throw new Error('Current password is incorrect', { cause: error });
        }
        await db.users.update(user.id, {
          ...(await hashPassword(pwdForm.newPwd)),
          password: null,
          passwordUpdatedAt: new Date().toISOString(),
        });
      }
      await db.auditLogs.add({ userId: user.id, userName: user.name, action: 'PASSWORD_CHANGE', details: 'User changed their own password', timestamp: new Date().toISOString(), synced: false });
      notify('Password changed.', 'success');
      setPwdForm({ current: '', newPwd: '', confirm: '' });
    } catch (error) {
      notify(error?.response?.data?.error || error.message || 'Password change failed', 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 500000) { notify('Image too large (max 500KB)', 'error'); return; }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target.result;
      try {
        const response = await updateProfileApi({ avatarUrl: dataUrl });
        updateUser(response.user || { avatar: dataUrl, avatarUrl: dataUrl });
        await db.users.update(user.id, { avatar: dataUrl, avatarUrl: dataUrl });
      } catch (error) {
        if (!shouldUseLocalFallback(error)) {
          notify(error?.response?.data?.error || error.message || 'Photo update failed', 'error');
          return;
        }
        await db.users.update(user.id, { avatar: dataUrl, avatarUrl: dataUrl });
        updateUser({ avatar: dataUrl, avatarUrl: dataUrl });
      }
      notify('Profile photo updated!', 'success');
    };
    reader.readAsDataURL(file);
  };

  const avatar = user?.avatarUrl || user?.avatar;

  const tabs = [
    { id: 'business', label: '🏪 Business Info' },
    { id: 'profile', label: '👤 My Profile' },
    { id: 'appearance', label: '🎨 Appearance' },
    { id: 'system', label: '⚙️ System' },
  ];

  return (
    <div style={{ padding: '24px', maxWidth: '800px' }} className="fade-in">
      <div style={{ marginBottom: '28px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>Settings</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>Configure your chemist system</p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '4px', marginBottom: '24px', background: 'var(--bg-secondary)', padding: '4px', borderRadius: '14px', flexWrap: 'wrap' }}>
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              flex: 1, padding: '10px 16px', borderRadius: '10px', border: 'none', cursor: 'pointer',
              background: tab === t.id ? 'var(--bg-card)' : 'transparent',
              color: tab === t.id ? 'var(--text-primary)' : 'var(--text-secondary)',
              fontSize: '13px', fontWeight: '700', transition: 'all 0.2s',
              boxShadow: tab === t.id ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
              minWidth: '120px',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Business Info */}
      {tab === 'business' && (
        <div className="card" style={{ padding: '28px' }}>
          <h3 style={{ margin: '0 0 20px', fontSize: '16px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Store size={16} color="var(--accent-green)" /> Business Information
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Chemist Name</label>
              <input className="input-field" placeholder="e.g. Kamau Pharmacy & Chemist" value={form.chemist_name} onChange={e => setForm(p => ({ ...p, chemist_name: e.target.value }))} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Address</label>
              <input className="input-field" placeholder="e.g. Tom Mboya Street, Nairobi" value={form.chemist_address} onChange={e => setForm(p => ({ ...p, chemist_address: e.target.value }))} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Phone</label>
                <input className="input-field" placeholder="+254 712 345 678" value={form.chemist_phone} onChange={e => setForm(p => ({ ...p, chemist_phone: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Email</label>
                <input className="input-field" placeholder="info@yourchemist.co.ke" value={form.chemist_email} onChange={e => setForm(p => ({ ...p, chemist_email: e.target.value }))} />
              </div>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Receipt Footer Message</label>
              <input className="input-field" placeholder="Thank you for choosing us!" value={form.receipt_footer} onChange={e => setForm(p => ({ ...p, receipt_footer: e.target.value }))} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Low Stock Alert Threshold</label>
              <input className="input-field" type="number" placeholder="10" value={form.low_stock_threshold} onChange={e => setForm(p => ({ ...p, low_stock_threshold: e.target.value }))} style={{ maxWidth: '200px' }} />
              <p style={{ margin: '6px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>Alert when stock falls below this number</p>
            </div>
          </div>
          <button className="btn-primary" style={{ marginTop: '24px' }} onClick={saveBusinessSettings} disabled={saving}>
            <Save size={15} /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      )}

      {/* Profile */}
      {tab === 'profile' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="card" style={{ padding: '28px' }}>
            <h3 style={{ margin: '0 0 20px', fontSize: '16px', fontWeight: '700' }}>Profile Photo</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <div style={{
                width: '80px', height: '80px', borderRadius: '20px',
                background: '#00d68f', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '28px', fontWeight: '800', color: '#000', overflow: 'hidden', flexShrink: 0,
              }}>
                {avatar
                  ? <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : (user?.name || '?').split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
                }
              </div>
              <div>
                <p style={{ margin: '0 0 10px', color: 'var(--text-secondary)', fontSize: '13px' }}>Upload a profile photo (max 500KB)</p>
                <label style={{
                  display: 'inline-flex', alignItems: 'center', gap: '8px',
                  padding: '10px 16px', borderRadius: '10px', cursor: 'pointer',
                  background: 'var(--bg-secondary)', border: '1px solid var(--border-light)',
                  fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)',
                  transition: 'all 0.2s',
                }}>
                  <Camera size={14} /> Change Photo
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatarChange} />
                </label>
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: '28px' }}>
            <h3 style={{ margin: '0 0 20px', fontSize: '16px', fontWeight: '700' }}>Account Info</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '8px' }}>
              {[
                { label: 'Full Name', value: user?.name },
                { label: 'Username', value: `@${user?.username}` },
                { label: 'Role', value: user?.role },
                { label: 'Email', value: user?.email || '—' },
              ].map(f => (
                <div key={f.label} style={{ padding: '14px', background: 'var(--bg-secondary)', borderRadius: '12px', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600', textTransform: 'uppercase', marginBottom: '4px' }}>{f.label}</div>
                  <div style={{ fontSize: '14px', fontWeight: '700' }}>{f.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding: '28px' }}>
            <h3 style={{ margin: '0 0 20px', fontSize: '16px', fontWeight: '700' }}>Change Password</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Current Password</label>
                <input className="input-field" type={showPwd ? 'text' : 'password'} placeholder="Enter current password" value={pwdForm.current} onChange={e => setPwdForm(p => ({ ...p, current: e.target.value }))} style={{ paddingRight: '44px' }} />
                <button onClick={() => setShowPwd(!showPwd)} style={{ position: 'absolute', right: '12px', bottom: '12px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>New Password</label>
                <input className="input-field" type={showPwd ? 'text' : 'password'} placeholder="Enter new password" value={pwdForm.newPwd} onChange={e => setPwdForm(p => ({ ...p, newPwd: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Confirm New Password</label>
                <input className="input-field" type={showPwd ? 'text' : 'password'} placeholder="Confirm new password" value={pwdForm.confirm} onChange={e => setPwdForm(p => ({ ...p, confirm: e.target.value }))} />
              </div>
            </div>
            <button className="btn-primary" style={{ marginTop: '20px' }} onClick={changePassword} disabled={savingPwd}>
              {savingPwd ? 'Saving...' : '🔑 Change Password'}
            </button>
          </div>
        </div>
      )}

      {/* Appearance */}
      {tab === 'appearance' && (
        <div className="card" style={{ padding: '28px' }}>
          <h3 style={{ margin: '0 0 20px', fontSize: '16px', fontWeight: '700' }}>Appearance</h3>
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '16px', borderRadius: '14px', background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            marginBottom: '16px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {darkMode ? <Moon size={20} color="#3b82f6" /> : <Sun size={20} color="#f59e0b" />}
              <div>
                <div style={{ fontSize: '14px', fontWeight: '700' }}>{darkMode ? 'Dark Mode' : 'Light Mode'}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Toggle between dark and light theme</div>
              </div>
            </div>
            <button
              onClick={toggleDarkMode}
              style={{
                padding: '10px 20px', borderRadius: '10px', border: 'none', cursor: 'pointer',
                background: darkMode ? '#3b82f620' : '#f59e0b20',
                color: darkMode ? '#3b82f6' : '#f59e0b',
                fontSize: '13px', fontWeight: '700',
              }}
            >
              Switch to {darkMode ? 'Light' : 'Dark'}
            </button>
          </div>

          <div style={{ padding: '16px', borderRadius: '14px', background: 'rgba(0,214,143,0.08)', border: '1px solid rgba(0,214,143,0.2)' }}>
            <div style={{ fontSize: '14px', fontWeight: '700', marginBottom: '8px' }}>🎨 Theme Preview</div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {['#00d68f', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'].map(c => (
                <div key={c} style={{ width: '32px', height: '32px', borderRadius: '8px', background: c }} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* System */}
      {tab === 'system' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="card" style={{ padding: '28px' }}>
            <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: '700' }}>System Information</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {[
                { label: 'Version', value: 'PharmaNexus v2.0.0' },
                { label: 'Build', value: '2026.05.16' },
                { label: 'Database', value: 'IndexedDB (Local)' },
                { label: 'Mode', value: 'PWA — Offline Ready' },
                { label: 'Currency', value: 'Kenyan Shillings (KSh)' },
                { label: 'Timezone', value: 'Africa/Nairobi (EAT, UTC+3)' },
              ].map(i => (
                <div key={i.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-secondary)', borderRadius: '10px', border: '1px solid var(--border)' }}>
                  <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{i.label}</span>
                  <span style={{ fontSize: '13px', fontWeight: '700' }}>{i.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding: '28px' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '16px', fontWeight: '700', color: '#ef4444' }}>⚠️ Danger Zone</h3>
            <p style={{ margin: '0 0 16px', color: 'var(--text-secondary)', fontSize: '13px' }}>These actions cannot be undone</p>
            <button
              className="btn-danger"
              onClick={async () => {
                if (window.confirm('Clear ALL local data and return to first-run setup? This cannot be undone.')) {
                  await db.delete();
                  localStorage.removeItem('chemist_session');
                  window.location.reload();
                }
              }}
            >
              <Trash2 size={15} /> Reset Local Database
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
