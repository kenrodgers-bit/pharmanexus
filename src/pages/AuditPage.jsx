import { useEffect, useState } from 'react';
import { db } from '../db/database';
import { formatDateTime, getInitials, getAvatarColor } from '../utils/helpers';
import { Search, Download, Activity } from 'lucide-react';
import { format } from 'date-fns';

const ACTION_COLORS = {
  LOGIN: '#00d68f', LOGOUT: '#94a3b8', SALE: '#3b82f6',
  PRODUCT_ADD: '#8b5cf6', PRODUCT_EDIT: '#f59e0b', PRODUCT_DELETE: '#ef4444',
  STAFF_ADD: '#06b6d4', STAFF_EDIT: '#f59e0b', STAFF_DELETE: '#ef4444',
  STAFF_ACTIVATE: '#00d68f', STAFF_DEACTIVATE: '#94a3b8',
  PASSWORD_RESET: '#8b5cf6', SYSTEM_INIT: '#3b82f6',
  STOCK_ADD: '#00d68f', STOCK_REMOVE: '#ef4444',
};

const ACTION_ICONS = {
  LOGIN: '🔐', LOGOUT: '🚪', SALE: '🛒',
  PRODUCT_ADD: '➕', PRODUCT_EDIT: '✏️', PRODUCT_DELETE: '🗑️',
  STAFF_ADD: '👤', STAFF_EDIT: '✏️', STAFF_DELETE: '❌',
  STAFF_ACTIVATE: '✅', STAFF_DEACTIVATE: '⛔',
  PASSWORD_RESET: '🔑', SYSTEM_INIT: '⚙️',
  STOCK_ADD: '📦', STOCK_REMOVE: '📉',
};

export default function AuditPage() {
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [filterAction, setFilterAction] = useState('All');
  const [loading, setLoading] = useState(false);

  useEffect(() => { loadLogs(); }, []);

  const loadLogs = async () => {
    setLoading(true);
    const all = await db.auditLogs.orderBy('timestamp').reverse().limit(500).toArray();
    setLogs(all);
    setLoading(false);
  };

  const uniqueActions = ['All', ...new Set(logs.map(l => l.action))];

  const filtered = logs.filter(l => {
    const matchSearch = !search || l.userName?.toLowerCase().includes(search.toLowerCase()) ||
      l.action?.toLowerCase().includes(search.toLowerCase()) ||
      l.details?.toLowerCase().includes(search.toLowerCase());
    const matchAction = filterAction === 'All' || l.action === filterAction;
    return matchSearch && matchAction;
  });

  const exportCSV = () => {
    const rows = [['Timestamp', 'User', 'Action', 'Details']];
    filtered.forEach(l => rows.push([formatDateTime(l.timestamp), l.userName, l.action, l.details]));
    const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `audit-log-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
  };

  return (
    <div style={{ padding: '24px' }} className="fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>Audit Logs</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
            Complete activity trail · {logs.length} records
          </p>
        </div>
        <button className="btn-secondary" onClick={exportCSV}><Download size={15} /> Export</button>
      </div>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
          <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input className="input-field" style={{ paddingLeft: '36px' }} placeholder="Search logs..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="input-field" style={{ width: 'auto', minWidth: '160px' }} value={filterAction} onChange={e => setFilterAction(e.target.value)}>
          {uniqueActions.map(a => <option key={a}>{a}</option>)}
        </select>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
            <div className="loading-spinner" style={{ margin: '0 auto 16px' }} /> Loading...
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)' }}>
                  {['Time', 'User', 'Action', 'Details'].map(h => (
                    <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={4} style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <Activity size={40} style={{ opacity: 0.2, marginBottom: '12px', display: 'block', margin: '0 auto 12px' }} />
                    No audit logs found
                  </td></tr>
                ) : (
                  filtered.map(log => {
                    const color = ACTION_COLORS[log.action] || '#94a3b8';
                    const icon = ACTION_ICONS[log.action] || '📋';
                    return (
                      <tr key={log.id} className="table-row">
                        <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap', fontFamily: 'JetBrains Mono, monospace' }}>
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{
                              width: '28px', height: '28px', borderRadius: '8px',
                              background: getAvatarColor(log.userName),
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '10px', fontWeight: '800', color: '#000', flexShrink: 0,
                            }}>
                              {getInitials(log.userName)}
                            </div>
                            <span style={{ fontSize: '13px', fontWeight: '600' }}>{log.userName}</span>
                          </div>
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            padding: '4px 10px', borderRadius: '8px',
                            background: `${color}20`, color, fontSize: '12px', fontWeight: '700',
                            border: `1px solid ${color}30`,
                          }}>
                            {icon} {log.action?.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td style={{ padding: '12px 16px', fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {log.details}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
