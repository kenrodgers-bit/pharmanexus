import { useCallback, useEffect, useState } from 'react';
import { db } from '../db/database';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { formatDateTime, getAvatarColor, getInitials } from '../utils/helpers';
import { hashPassword, isStrongPassword } from '../utils/security';
import { createUser, deleteUserAccount, getUsers, resetUserPassword, updateUserAccount } from '../api/users.js';
import { Check, Edit3, Key, Plus, Shield, Trash2, User, UserCheck, Users, UserX, X } from 'lucide-react';

const EMPTY = { name: '', username: '', email: '', phone: '', role: 'cashier', password: '', active: true };
const isMongoId = (id) => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
const shouldUseLocalFallback = (error) =>
  !navigator.onLine || !error?.response || error.response.status === 404 || error.response.status >= 500;

export default function StaffPage() {
  const { user } = useAuth();
  const { notify } = useApp();
  const [staff, setStaff] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [showResetPwd, setShowResetPwd] = useState(null);
  const [newPwd, setNewPwd] = useState('');

  const loadStaff = useCallback(async () => {
    try {
      const apiUsers = await getUsers();
      setStaff(apiUsers.filter((staffUser) => String(staffUser.id) !== String(user.id)));
    } catch {
      const all = await db.users.toArray();
      setStaff(all.filter((staffUser) => String(staffUser.id) !== String(user.id)));
    }
  }, [user.id]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const openAdd = () => {
    setForm(EMPTY);
    setEditing(null);
    setShowModal(true);
  };

  const openEdit = (staffUser) => {
    setForm({
      name: staffUser.name,
      username: staffUser.username,
      email: staffUser.email || '',
      phone: staffUser.phone || '',
      role: staffUser.role,
      password: '',
      active: staffUser.active,
    });
    setEditing(staffUser.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.username) {
      notify('Name and username required', 'error');
      return;
    }
    if (!editing && !form.password) {
      notify('Password required for new staff', 'error');
      return;
    }
    if (form.password && !isStrongPassword(form.password)) {
      notify('Password must be at least 8 characters', 'error');
      return;
    }

    setSaving(true);
    try {
      const username = form.username.toLowerCase().trim();

      if (editing) {
        const updates = {
          name: form.name.trim(),
          username,
          email: form.email.trim(),
          phone: form.phone.trim(),
          role: form.role,
          active: form.active,
        };

        if (isMongoId(editing)) {
          await updateUserAccount(editing, updates);
          if (form.password) {
            await resetUserPassword(editing, form.password);
          }
        } else {
          const existing = await db.users.where('username').equals(username).first();
          if (existing && existing.id !== editing) {
            notify('Username already taken', 'error');
            setSaving(false);
            return;
          }
          if (form.password) {
            Object.assign(updates, await hashPassword(form.password), {
              password: null,
              passwordUpdatedAt: new Date().toISOString(),
            });
          }
          await db.users.update(editing, updates);
        }
        await db.auditLogs.add({
          userId: user.id,
          userName: user.name,
          action: 'STAFF_EDIT',
          details: `Edited staff: ${form.name}`,
          timestamp: new Date().toISOString(),
          synced: false,
        });
        notify('Staff updated.', 'success');
      } else {
        try {
          await createUser({
            name: form.name.trim(),
            username,
            email: form.email.trim(),
            phone: form.phone.trim(),
            role: form.role,
            password: form.password,
          });
        } catch (error) {
          if (!shouldUseLocalFallback(error)) throw error;
          const existing = await db.users.where('username').equals(username).first();
          if (existing) {
            notify('Username already taken', 'error');
            setSaving(false);
            return;
          }
          const passwordFields = await hashPassword(form.password);
          await db.users.add({
            ...form,
            ...passwordFields,
            password: null,
            username,
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
            createdAt: new Date().toISOString(),
            lastLogin: null,
            avatar: null,
            passwordUpdatedAt: new Date().toISOString(),
          });
        }
        await db.auditLogs.add({
          userId: user.id,
          userName: user.name,
          action: 'STAFF_ADD',
          details: `Added staff: ${form.name}`,
          timestamp: new Date().toISOString(),
          synced: false,
        });
        notify('Staff account created.', 'success');
      }

      setShowModal(false);
      loadStaff();
    } catch (err) {
      notify('Error: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (staffUser) => {
    if (isMongoId(staffUser.id)) {
      await updateUserAccount(staffUser.id, { active: !staffUser.active });
    } else {
      await db.users.update(staffUser.id, { active: !staffUser.active });
    }
    await db.auditLogs.add({
      userId: user.id,
      userName: user.name,
      action: staffUser.active ? 'STAFF_DEACTIVATE' : 'STAFF_ACTIVATE',
      details: `${staffUser.active ? 'Deactivated' : 'Activated'}: ${staffUser.name}`,
      timestamp: new Date().toISOString(),
      synced: false,
    });
    notify(`${staffUser.name} ${staffUser.active ? 'deactivated' : 'activated'}`, 'info');
    loadStaff();
  };

  const resetPassword = async () => {
    if (!isStrongPassword(newPwd)) {
      notify('Password must be at least 8 characters', 'error');
      return;
    }
    if (isMongoId(showResetPwd.id)) {
      await resetUserPassword(showResetPwd.id, newPwd);
    } else {
      await db.users.update(showResetPwd.id, {
        ...(await hashPassword(newPwd)),
        password: null,
        passwordUpdatedAt: new Date().toISOString(),
      });
    }
    await db.auditLogs.add({
      userId: user.id,
      userName: user.name,
      action: 'PASSWORD_RESET',
      details: `Reset password for: ${showResetPwd.name}`,
      timestamp: new Date().toISOString(),
      synced: false,
    });
    notify('Password reset.', 'success');
    setShowResetPwd(null);
    setNewPwd('');
  };

  const removeStaff = async (staffUser) => {
    if (!window.confirm(`Remove ${staffUser.name}? This cannot be undone.`)) return;
    try {
      if (isMongoId(staffUser.id)) {
        await deleteUserAccount(staffUser.id);
      } else {
        await db.users.delete(staffUser.id);
      }
      await db.auditLogs.add({
        userId: user.id,
        userName: user.name,
        action: 'STAFF_REMOVE',
        details: `Removed staff: ${staffUser.name}`,
        timestamp: new Date().toISOString(),
        synced: false,
      });
      notify(`${staffUser.name} removed`, 'info');
      loadStaff();
    } catch (error) {
      notify('Error: ' + (error?.response?.data?.error || error.message), 'error');
    }
  };

  const activeStaff = staff.filter((staffUser) => staffUser.active);
  const inactiveStaff = staff.filter((staffUser) => !staffUser.active);

  return (
    <div style={{ padding: '24px' }} className="fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>Staff Management</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
            {activeStaff.length} active - {inactiveStaff.length} inactive staff members
          </p>
        </div>
        <button className="btn-primary" onClick={openAdd}><Plus size={16} /> Add Staff</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
        {staff.length === 0 ? (
          <div className="card" style={{ padding: '60px', textAlign: 'center', gridColumn: '1/-1' }}>
            <Users size={40} style={{ opacity: 0.2, marginBottom: '12px' }} />
            <p style={{ margin: 0, color: 'var(--text-muted)' }}>No staff members yet</p>
          </div>
        ) : (
          staff.map((staffUser) => (
            <div key={staffUser.id} className="card" style={{ padding: '20px', opacity: staffUser.active ? 1 : 0.7 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '16px' }}>
                <div style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '14px',
                  background: staffUser.avatar ? 'none' : getAvatarColor(staffUser.name),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '18px',
                  fontWeight: '800',
                  color: '#000',
                  flexShrink: 0,
                  overflow: 'hidden',
                }}>
                  {staffUser.avatar ? <img src={staffUser.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : getInitials(staffUser.name)}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>{staffUser.name}</span>
                    <span className={`badge ${staffUser.active ? 'badge-green' : 'badge-red'}`} style={{ fontSize: '11px' }}>
                      {staffUser.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px' }}>@{staffUser.username}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                    {staffUser.role === 'admin' ? <Shield size={12} color="var(--accent-green)" /> : <User size={12} color="var(--accent-blue)" />}
                    <span style={{ fontSize: '12px', color: staffUser.role === 'admin' ? 'var(--accent-green)' : 'var(--accent-blue)', fontWeight: '600', textTransform: 'capitalize' }}>
                      {staffUser.role}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px', marginBottom: '12px' }}>
                {staffUser.phone && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px' }}>Phone: {staffUser.phone}</div>}
                {staffUser.email && <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '4px' }}>Email: {staffUser.email}</div>}
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Last login: {staffUser.lastLogin ? formatDateTime(staffUser.lastLogin) : 'Never'}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button className="staff-action staff-action-blue" onClick={() => openEdit(staffUser)}>
                  <Edit3 size={12} /> Edit
                </button>
                <button className="staff-action staff-action-purple" onClick={() => { setShowResetPwd(staffUser); setNewPwd(''); }}>
                  <Key size={12} /> Reset
                </button>
                <button className={staffUser.active ? 'staff-action staff-action-red' : 'staff-action staff-action-green'} onClick={() => toggleActive(staffUser)}>
                  {staffUser.active ? <><UserX size={12} /> Deactivate</> : <><UserCheck size={12} /> Activate</>}
                </button>
                <button className="staff-action staff-action-red" onClick={() => removeStaff(staffUser)}>
                  <Trash2 size={12} /> Remove
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800' }}>{editing ? 'Edit Staff' : 'Add Staff Member'}</h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={20} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <label>
                <span className="field-label">Full Name *</span>
                <input className="input-field" placeholder="e.g. Jane Wanjiku" value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} />
              </label>
              <label>
                <span className="field-label">Username *</span>
                <input className="input-field" placeholder="e.g. jane" value={form.username} onChange={(event) => setForm((prev) => ({ ...prev, username: event.target.value }))} />
              </label>
              <div className="two-column-fields">
                <label>
                  <span className="field-label">Email</span>
                  <input className="input-field" type="email" placeholder="staff@chemist.co.ke" value={form.email} onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))} />
                </label>
                <label>
                  <span className="field-label">Phone</span>
                  <input className="input-field" placeholder="+254..." value={form.phone} onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))} />
                </label>
              </div>
              <label>
                <span className="field-label">Role</span>
                <select className="input-field" value={form.role} onChange={(event) => setForm((prev) => ({ ...prev, role: event.target.value }))}>
                  <option value="cashier">Cashier</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <label>
                <span className="field-label">{editing ? 'New Password (leave blank to keep)' : 'Password *'}</span>
                <input className="input-field" type="password" placeholder="At least 8 characters" value={form.password} onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <input type="checkbox" checked={form.active} onChange={(event) => setForm((prev) => ({ ...prev, active: event.target.checked }))} style={{ width: '18px', height: '18px' }} />
                <span style={{ fontSize: '14px', fontWeight: '600' }}>Account is active</span>
              </label>
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '24px', justifyContent: 'flex-end' }}>
              <button className="btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : <><Check size={15} /> {editing ? 'Update' : 'Create Account'}</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {showResetPwd && (
        <div className="modal-backdrop" onClick={() => setShowResetPwd(null)}>
          <div className="modal" style={{ maxWidth: '380px' }} onClick={(event) => event.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', fontSize: '18px', fontWeight: '800' }}>Reset Password</h3>
            <p style={{ margin: '0 0 20px', color: 'var(--text-secondary)', fontSize: '14px' }}>
              Set new password for <strong>{showResetPwd.name}</strong>
            </p>
            <input className="input-field" type="password" placeholder="New password (min 8 chars)" value={newPwd} onChange={(event) => setNewPwd(event.target.value)} style={{ marginBottom: '16px' }} />
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button className="btn-secondary" onClick={() => setShowResetPwd(null)}>Cancel</button>
              <button className="btn-primary" onClick={resetPassword}><Key size={14} /> Reset</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
