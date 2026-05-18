import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { db } from '../db/database';
import { changePasswordApi, updateProfileApi } from '../api/auth.js';
import { getInitials, getAvatarColor, formatDateTime } from '../utils/helpers';
import { hashPassword, isStrongPassword, verifyPassword } from '../utils/security';
import { Eye, EyeOff, Camera, Save } from 'lucide-react';

const shouldUseLocalFallback = (error) =>
  !navigator.onLine || !error?.response || error.response.status === 404 || error.response.status >= 500;

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const { notify } = useApp();
  const [pwdForm, setPwdForm] = useState({ current: '', newPwd: '', confirm: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);

  const changePassword = async () => {
    if (!pwdForm.current || !pwdForm.newPwd || !pwdForm.confirm) { notify('Fill all fields', 'error'); return; }
    if (pwdForm.newPwd !== pwdForm.confirm) { notify('Passwords do not match', 'error'); return; }
    if (!isStrongPassword(pwdForm.newPwd)) { notify('Password must be at least 8 characters', 'error'); return; }
    setSaving(true);
    try {
      try {
        await changePasswordApi({ currentPassword: pwdForm.current, newPassword: pwdForm.newPwd });
      } catch (error) {
        if (!shouldUseLocalFallback(error)) throw error;
        const dbUser = await db.users.get(user.id);
        const currentOk = await verifyPassword(pwdForm.current, dbUser);
        if (!dbUser || (!currentOk && dbUser.password !== pwdForm.current)) {
          throw new Error('Current password incorrect', { cause: error });
        }
        await db.users.update(user.id, {
          ...(await hashPassword(pwdForm.newPwd)),
          password: null,
          passwordUpdatedAt: new Date().toISOString(),
        });
      }
      await db.auditLogs.add({ userId: user.id, userName: user.name, action: 'PASSWORD_CHANGE', details: 'User changed password', timestamp: new Date().toISOString(), synced: false });
      notify('Password changed.', 'success');
      setPwdForm({ current: '', newPwd: '', confirm: '' });
    } catch (error) {
      notify(error?.response?.data?.error || error.message || 'Password change failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatar = async (e) => {
    const file = e.target.files[0];
    if (!file || file.size > 500000) { notify('Image too large (max 500KB)', 'error'); return; }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const avatarUrl = ev.target.result;
      try {
        const response = await updateProfileApi({ avatarUrl });
        updateUser(response.user || { avatarUrl });
        await db.users.update(user.id, { avatar: avatarUrl, avatarUrl });
      } catch (error) {
        if (!shouldUseLocalFallback(error)) {
          notify(error?.response?.data?.error || error.message || 'Photo update failed', 'error');
          return;
        }
        await db.users.update(user.id, { avatar: avatarUrl, avatarUrl });
        updateUser({ avatar: avatarUrl, avatarUrl });
      }
      notify('Photo updated!', 'success');
    };
    reader.readAsDataURL(file);
  };

  const avatar = user?.avatarUrl || user?.avatar;

  return (
    <div style={{ padding: '24px', maxWidth: '600px' }} className="fade-in">
      <h2 style={{ margin: '0 0 24px', fontSize: '20px', fontWeight: '800' }}>My Profile</h2>

      {/* Avatar */}
      <div className="card" style={{ padding: '28px', marginBottom: '16px', textAlign: 'center' }}>
        <div style={{
          width: '90px', height: '90px', borderRadius: '24px',
          background: avatar ? 'none' : getAvatarColor(user?.name),
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '28px', fontWeight: '800', color: '#000',
          marginBottom: '16px', overflow: 'hidden',
        }}>
          {avatar ? <img src={avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : getInitials(user?.name)}
        </div>
        <div style={{ fontSize: '20px', fontWeight: '800' }}>{user?.name}</div>
        <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '4px' }}>@{user?.username} · {user?.role}</div>
        {user?.lastLogin && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>Last login: {formatDateTime(user.lastLogin)}</div>}

        <label style={{
          display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '16px',
          padding: '10px 20px', borderRadius: '10px', cursor: 'pointer',
          background: 'var(--bg-secondary)', border: '1px solid var(--border)',
          fontSize: '13px', fontWeight: '600', transition: 'all 0.2s',
        }}>
          <Camera size={14} /> Change Photo
          <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatar} />
        </label>
      </div>

      {/* Change password */}
      <div className="card" style={{ padding: '28px' }}>
        <h3 style={{ margin: '0 0 20px', fontSize: '16px', fontWeight: '700' }}>🔑 Change Password</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {[
            { key: 'current', label: 'Current Password', placeholder: 'Enter current password' },
            { key: 'newPwd', label: 'New Password', placeholder: 'Enter new password' },
            { key: 'confirm', label: 'Confirm New Password', placeholder: 'Confirm password' },
          ].map(f => (
            <div key={f.key}>
              <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>{f.label}</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input-field"
                  type={showPwd ? 'text' : 'password'}
                  placeholder={f.placeholder}
                  value={pwdForm[f.key]}
                  onChange={e => setPwdForm(p => ({ ...p, [f.key]: e.target.value }))}
                  style={{ paddingRight: '44px' }}
                />
                {f.key === 'current' && (
                  <button onClick={() => setShowPwd(!showPwd)} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}>
                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <button className="btn-primary" style={{ marginTop: '20px' }} onClick={changePassword} disabled={saving}>
          <Save size={14} /> {saving ? 'Saving...' : 'Change Password'}
        </button>
      </div>
    </div>
  );
}
