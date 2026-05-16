import { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Menu, Sun, Moon, Bell } from 'lucide-react';

export default function Topbar({ currentPage, alertCount, setCurrentPage }) {
  const { darkMode, toggleDarkMode, setSidebarOpen } = useApp();
  const { user } = useAuth();
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  const titles = {
    dashboard: 'Dashboard',
    pos: 'Point of Sale',
    stock: 'Stock & Products',
    staff: 'Staff Management',
    reports: 'Sales Reports',
    audit: 'Audit Logs',
    alerts: 'Alerts & Notifications',
    whatsapp: 'WhatsApp Reports',
    settings: 'Settings',
    profile: 'My Profile',
    'my-sales': 'My Sales History',
  };

  return (
    <header style={{
      height: '64px', background: 'var(--bg-secondary)',
      borderBottom: '1px solid var(--border)',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '0 20px', position: 'sticky', top: 0, zIndex: 40,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {/* Mobile menu */}
        <button
          onClick={() => setSidebarOpen(true)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--text-secondary)', padding: '6px',
            display: 'flex', alignItems: 'center',
          }}
          className="md-hide"
        >
          <Menu size={22} />
        </button>

        <div>
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)' }}>
            {titles[currentPage] || 'KemistPOS'}
          </h1>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
            {new Date().toLocaleDateString('en-KE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button
          onClick={toggleDarkMode}
          style={{
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: '10px', padding: '8px', cursor: 'pointer',
            color: 'var(--text-secondary)', display: 'flex', transition: 'all 0.2s',
          }}
          title="Toggle theme"
        >
          {darkMode ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        {user?.role === 'admin' && (
          <button
            onClick={() => setCurrentPage('alerts')}
            style={{
              background: 'var(--bg-card)', border: '1px solid var(--border)',
              borderRadius: '10px', padding: '8px', cursor: 'pointer',
              color: alertCount > 0 ? '#f59e0b' : 'var(--text-secondary)',
              display: 'flex', position: 'relative', transition: 'all 0.2s',
            }}
            title="Alerts"
          >
            <Bell size={17} />
            {alertCount > 0 && (
              <span style={{
                position: 'absolute', top: '-4px', right: '-4px',
                background: '#ef4444', color: 'white', borderRadius: '10px',
                padding: '1px 5px', fontSize: '10px', fontWeight: '800',
                minWidth: '17px', textAlign: 'center', lineHeight: '14px',
              }}>
                {alertCount}
              </span>
            )}
          </button>
        )}

        {/* Online indicator */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '6px',
          padding: '6px 12px', background: 'var(--bg-card)',
          border: '1px solid var(--border)', borderRadius: '10px',
          fontSize: '12px', fontWeight: '600', color: online ? 'var(--accent-green)' : 'var(--accent-orange)',
        }}>
          <div style={{
            width: '7px', height: '7px', borderRadius: '50%',
            background: online ? 'var(--accent-green)' : 'var(--accent-orange)',
            animation: 'pulseGlow 2s ease-in-out infinite',
          }} />
          <span style={{ display: 'none' }} className="desktop-show">{online ? 'Online' : 'Offline'}</span>
        </div>
      </div>
    </header>
  );
}
