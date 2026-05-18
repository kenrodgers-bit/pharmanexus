import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Pill } from 'lucide-react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { db, seedDatabase } from './db/database';
import { syncPendingSales } from './services/sync.js';
import { isExpired, isLowStock } from './utils/helpers';

import LoginPage from './pages/LoginPage';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import NotificationToast from './components/NotificationToast';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const CashierDashboard = lazy(() => import('./pages/CashierDashboard'));
const POSPage = lazy(() => import('./pages/POSPage'));
const StockPage = lazy(() => import('./pages/StockPage'));
const StaffPage = lazy(() => import('./pages/StaffPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const AuditPage = lazy(() => import('./pages/AuditPage'));
const AlertsPage = lazy(() => import('./pages/AlertsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const MySalesPage = lazy(() => import('./pages/MySalesPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));

function AppContent() {
  const { user, loading } = useAuth();
  const [initialized, setInitialized] = useState(false);
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [alertCount, setAlertCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';
  const defaultRoute = '/dashboard';

  const initApp = useCallback(async () => {
    try {
      await seedDatabase();
    } catch (error) {
      console.error('Failed to initialize local database', error);
    }
    setInitialized(true);
  }, []);

  const loadAlertCount = useCallback(async () => {
    try {
      const products = await db.products.toArray();
      const low = products.filter((product) => isLowStock(product.quantity, product.minStock || 10)).length;
      const expired = products.filter((product) => isExpired(product.expiryDate)).length;
      setAlertCount(low + expired);
    } catch (error) {
      console.warn('Unable to load alert count', error);
    }
  }, []);

  useEffect(() => {
    initApp();
  }, [initApp]);

  useEffect(() => {
    if (user) {
      loadAlertCount();
      if (navigator.onLine) {
        syncPendingSales().catch((error) => console.warn('Unable to sync pending sales', error));
      }
    }
  }, [loadAlertCount, user]);

  useEffect(() => {
    const currentPath = location.pathname.replace(/^\//, '');
    setCurrentPage(currentPath || 'dashboard');
    if (user && location.pathname === '/') {
      navigate(defaultRoute, { replace: true });
    }
  }, [location.pathname, navigate, defaultRoute, user]);

  const goToPage = (page) => navigate(`/${page}`);

  if (loading || !initialized) {
    return (
      <div className="app-loading">
        <div className="brand-mark">
          <Pill size={30} color="#001411" />
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '22px', fontWeight: '800', marginBottom: '8px' }}>PharmaNexus</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '14px' }}>
            <div className="loading-spinner" style={{ width: '16px', height: '16px' }} />
            Loading system...
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <Sidebar currentPage={currentPage} navigate={goToPage} alertCount={alertCount} />
      <div className="main-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Topbar currentPage={currentPage} alertCount={alertCount} navigate={goToPage} />
        <main style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
          <Suspense fallback={<div style={{ padding: '32px', color: 'var(--text-secondary)' }}>Loading page...</div>}>
            <Routes>
              <Route path="/dashboard" element={isAdmin ? <Dashboard navigate={goToPage} /> : <CashierDashboard navigate={goToPage} />} />
              <Route path="/pos" element={<POSPage />} />
              <Route path="/stock" element={isAdmin ? <StockPage /> : <Navigate to="/dashboard" replace />} />
              <Route path="/staff" element={isAdmin ? <StaffPage /> : <Navigate to="/dashboard" replace />} />
              <Route path="/reports" element={isAdmin ? <ReportsPage /> : <Navigate to="/dashboard" replace />} />
              <Route path="/audit" element={isAdmin ? <AuditPage /> : <Navigate to="/dashboard" replace />} />
              <Route path="/alerts" element={isAdmin ? <AlertsPage navigate={goToPage} /> : <Navigate to="/dashboard" replace />} />
              <Route path="/settings" element={isAdmin ? <SettingsPage /> : <Navigate to="/profile" replace />} />
              <Route path="/my-sales" element={<MySalesPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/" element={<Navigate to={defaultRoute} replace />} />
              <Route path="*" element={<Navigate to={defaultRoute} replace />} />
            </Routes>
          </Suspense>
        </main>
      </div>
      <NotificationToast />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </AppProvider>
  );
}
