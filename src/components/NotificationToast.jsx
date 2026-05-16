import { useApp } from '../context/AppContext';
import { CheckCircle, XCircle, AlertTriangle, Info, X } from 'lucide-react';

export default function NotificationToast() {
  const { notifications, dismiss } = useApp();

  const icons = {
    success: <CheckCircle size={18} style={{ color: '#00d68f', flexShrink: 0 }} />,
    error: <XCircle size={18} style={{ color: '#ef4444', flexShrink: 0 }} />,
    warning: <AlertTriangle size={18} style={{ color: '#f59e0b', flexShrink: 0 }} />,
    info: <Info size={18} style={{ color: '#3b82f6', flexShrink: 0 }} />,
  };

  const colors = {
    success: { bg: 'rgba(0,214,143,0.1)', border: 'rgba(0,214,143,0.3)' },
    error: { bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.3)' },
    warning: { bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.3)' },
    info: { bg: 'rgba(59,130,246,0.1)', border: 'rgba(59,130,246,0.3)' },
  };

  return (
    <div style={{ position: 'fixed', top: '20px', right: '20px', zIndex: 9999, display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '360px' }}>
      {notifications.map(n => {
        const c = colors[n.type] || colors.info;
        return (
          <div
            key={n.id}
            style={{
              display: 'flex', alignItems: 'center', gap: '12px',
              padding: '14px 16px',
              background: 'var(--bg-card)', border: `1px solid ${c.border}`,
              borderRadius: '14px', boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
              animation: 'slideInRight 0.3s ease',
              backdropFilter: 'blur(20px)',
            }}
          >
            {icons[n.type] || icons.info}
            <span style={{ flex: 1, fontSize: '14px', fontWeight: '500', color: 'var(--text-primary)' }}>
              {n.message}
            </span>
            <button
              onClick={() => dismiss(n.id)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 0, display: 'flex', flexShrink: 0 }}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
