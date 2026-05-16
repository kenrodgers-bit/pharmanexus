import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { getInitials, getAvatarColor } from '../utils/helpers';
import {
  LayoutDashboard, ShoppingCart, Package, Users, BarChart3,
  FileText, Settings, LogOut, Pill, ChevronRight,
  AlertTriangle, ClipboardList, MessageCircle, X
} from 'lucide-react';

const NAV_ADMIN = [
  { icon: LayoutDashboard, label: 'Dashboard', path: 'dashboard' },
  { icon: ShoppingCart, label: 'Point of Sale', path: 'pos' },
  { icon: Package, label: 'Stock & Products', path: 'stock' },
  { icon: Users, label: 'Staff Management', path: 'staff' },
  { icon: BarChart3, label: 'Sales Reports', path: 'reports' },
  { icon: FileText, label: 'Audit Logs', path: 'audit' },
  { icon: AlertTriangle, label: 'Alerts', path: 'alerts', badge: true },
  { icon: MessageCircle, label: 'WhatsApp Reports', path: 'whatsapp' },
  { icon: Settings, label: 'Settings', path: 'settings' },
];

const NAV_CASHIER = [
  { icon: ShoppingCart, label: 'Point of Sale', path: 'pos' },
  { icon: ClipboardList, label: 'My Sales', path: 'my-sales' },
  { icon: Settings, label: 'My Profile', path: 'profile' },
];

export default function Sidebar({ currentPage, setCurrentPage, alertCount }) {
  const { user, logout } = useAuth();
  const { sidebarOpen, setSidebarOpen } = useApp();
  const isAdmin = user?.role === 'admin';
  const navItems = isAdmin ? NAV_ADMIN : NAV_CASHIER;

  const navigate = (path) => {
    setCurrentPage(path);
    setSidebarOpen(false);
  };

  return (
    <>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 49, backdropFilter: 'blur(4px)' }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`sidebar${sidebarOpen ? ' open' : ''}`} style={{ display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '20px 16px 16px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '36px', height: '36px', borderRadius: '10px',
                background: 'linear-gradient(135deg, #00d68f, #00b87a)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0,
              }}>
                <Pill size={18} color="#000" />
              </div>
              <div>
                <div style={{ fontWeight: '800', fontSize: '15px', color: 'var(--text-primary)', lineHeight: 1 }}>KemistPOS</div>
                <div style={{ fontSize: '11px', color: 'var(--accent-green)', fontWeight: '600' }}>
                  {isAdmin ? '⭐ Admin' : '🏪 Cashier'}
                </div>
              </div>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'none' }}
              className="md:hidden sidebar-close"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, overflowY: 'auto', padding: '12px 0' }}>
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = currentPage === item.path;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`nav-item${isActive ? ' active' : ''}`}
                style={{ width: '100%', textAlign: 'left', position: 'relative' }}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.badge && alertCount > 0 && (
                  <span style={{
                    background: '#ef4444', color: 'white', borderRadius: '10px',
                    padding: '2px 7px', fontSize: '11px', fontWeight: '700',
                    minWidth: '20px', textAlign: 'center',
                  }}>
                    {alertCount}
                  </span>
                )}
                {isActive && <ChevronRight size={14} style={{ opacity: 0.5 }} />}
              </button>
            );
          })}
        </nav>

        {/* User section */}
        <div style={{ padding: '12px 8px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
          <button
            onClick={() => navigate(isAdmin ? 'settings' : 'profile')}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: '10px',
              padding: '10px', borderRadius: '12px', background: 'none', border: 'none',
              cursor: 'pointer', transition: 'background 0.2s', textAlign: 'left',
            }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-card)'}
            onMouseLeave={e => e.currentTarget.style.background = 'none'}
          >
            <div style={{
              width: '36px', height: '36px', borderRadius: '10px',
              background: user?.avatar ? 'none' : getAvatarColor(user?.name),
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '13px', fontWeight: '700', color: '#000', flexShrink: 0,
              overflow: 'hidden',
            }}>
              {user?.avatar
                ? <img src={user.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : getInitials(user?.name)
              }
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user?.name}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                {user?.role}
              </div>
            </div>
          </button>

          <button
            onClick={logout}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: '10px',
              padding: '10px 16px', borderRadius: '12px', background: 'none',
              border: 'none', cursor: 'pointer', color: '#ef4444',
              fontSize: '14px', fontWeight: '600', transition: 'background 0.2s',
            }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.08)'}
            onMouseLeave={e => e.currentTarget.style.background = 'none'}
          >
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
