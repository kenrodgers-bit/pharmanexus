import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Pill } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { db, seedDatabase } from './db/database';
import { isExpired, isLowStock } from './utils/helpers';

import LoginPage from './pages/LoginPage';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import NotificationToast from './components/NotificationToast';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const POSPage = lazy(() => import('./pages/POSPage'));
const StockPage = lazy(() => import('./pages/StockPage'));
const StaffPage = lazy(() => import('./pages/StaffPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const AuditPage = lazy(() => import('./pages/AuditPage'));
const AlertsPage = lazy(() => import('./pages/AlertsPage'));
const WhatsAppPage = lazy(() => import('./pages/WhatsAppPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const MySalesPage = lazy(() => import('./pages/MySalesPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));

function AppContent() {
  const { user, loading } = useAuth();
  const [initialized, setInitialized] = useState(false);
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [alertCount, setAlertCount] = useState(0);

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
      setCurrentPage(user.role === 'admin' ? 'dashboard' : 'pos');
      loadAlertCount();
    }
  }, [loadAlertCount, user]);

  if (loading || !initialized) {
    return (
      <div className="app-loading">
        <div className="brand-mark">
          <Pill size={30} color="#001411" />
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '22px', fontWeight: '800', marginBottom: '8px' }}>KemistPOS</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '14px' }}>
            <div className="loading-spinner" style={{ width: '16px', height: '16px' }} />
            Loading system...
          </div>
        </div>
      </div>
    );
  }

  if (!user) return <LoginPage />;
  const isAdmin = user.role === 'admin';

  const renderPage = () => {
    if (currentPage === 'pos') return <POSPage />;
    if (currentPage === 'my-sales') return <MySalesPage />;
    if (currentPage === 'profile') return <ProfilePage />;
    if (!isAdmin) return <POSPage />;

    switch (currentPage) {
      case 'dashboard':
        return <Dashboard setCurrentPage={setCurrentPage} />;
      case 'stock':
        return <StockPage />;
      case 'staff':
        return <StaffPage />;
      case 'reports':
        return <ReportsPage />;
      case 'audit':
        return <AuditPage />;
      case 'alerts':
        return <AlertsPage setCurrentPage={setCurrentPage} />;
      case 'whatsapp':
        return <WhatsAppPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <Dashboard setCurrentPage={setCurrentPage} />;
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <Sidebar currentPage={currentPage} setCurrentPage={setCurrentPage} alertCount={alertCount} />
      <div className="main-content" style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Topbar currentPage={currentPage} alertCount={alertCount} setCurrentPage={setCurrentPage} />
        <main style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
          <Suspense fallback={<div style={{ padding: '32px', color: 'var(--text-secondary)' }}>Loading page...</div>}>
            {renderPage()}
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
