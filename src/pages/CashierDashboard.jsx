import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Banknote, ClipboardList, ReceiptText, ShoppingCart, Smartphone, WifiOff, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { db } from '../db/database.js';
import { getCashierDashboard } from '../api/dashboard.js';
import { formatDateTime, formatKsh } from '../utils/helpers.js';

const getSaleTime = (sale) => sale.createdAt || sale.timestamp || sale.updatedAt || new Date().toISOString();

export default function CashierDashboard({ navigate }) {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    totalSales: 0,
    transactions: 0,
    cashSales: 0,
    mpesaSales: 0,
    lowStockCount: 0,
    recentSales: [],
  });
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);

  const loadLocalStats = useCallback(async () => {
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);

    const allSales = await db.sales.toArray();
    const mySales = allSales.filter((sale) =>
      String(sale.cashierId) === String(user.id) || sale.cashierName === user.name
    );
    const todaySales = mySales.filter((sale) => {
      const saleTime = new Date(getSaleTime(sale));
      return saleTime >= start && saleTime <= end;
    });
    const products = await db.products.toArray();

    return {
      totalSales: todaySales.reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0),
      transactions: todaySales.length,
      cashSales: todaySales.filter((sale) => sale.paymentMethod === 'cash' || sale.paymentMethod === 'Cash').length,
      mpesaSales: todaySales.filter((sale) => sale.paymentMethod === 'mpesa' || sale.paymentMethod === 'M-Pesa').length,
      lowStockCount: products.filter((product) => product.active !== false && Number(product.quantity || 0) <= Number(product.minStock || 10)).length,
      recentSales: mySales.sort((a, b) => new Date(getSaleTime(b)) - new Date(getSaleTime(a))).slice(0, 8),
    };
  }, [user.id, user.name]);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const dashboard = await getCashierDashboard();
      setStats(dashboard);
      setOfflineMode(false);
    } catch {
      setStats(await loadLocalStats());
      setOfflineMode(true);
    } finally {
      setLoading(false);
    }
  }, [loadLocalStats]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const lastSale = stats.recentSales?.[0];
  const averageSale = stats.transactions ? stats.totalSales / stats.transactions : 0;

  const statCards = useMemo(() => ([
    { label: 'Today Sales', value: formatKsh(stats.totalSales), icon: Banknote, color: '#00d68f' },
    { label: 'Transactions', value: stats.transactions, icon: ReceiptText, color: '#3b82f6' },
    { label: 'Average Sale', value: formatKsh(averageSale), icon: Zap, color: '#f59e0b' },
    { label: 'Cash / M-Pesa', value: `${stats.cashSales} / ${stats.mpesaSales}`, icon: Smartphone, color: '#8b5cf6' },
  ]), [averageSale, stats.cashSales, stats.mpesaSales, stats.totalSales, stats.transactions]);

  return (
    <div style={{ padding: '24px' }} className="fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>Cashier Dashboard</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
            Welcome back, {user.name}. Keep checkout fast and accurate.
          </p>
        </div>
        {offlineMode && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '10px 12px', borderRadius: '8px',
            background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)',
            color: '#f59e0b', fontSize: '13px', fontWeight: '700',
          }}>
            <WifiOff size={16} /> Offline data
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '20px' }}>
        {statCards.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="card" style={{ padding: '16px', borderTop: `2px solid ${color}` }}>
            <Icon size={20} color={color} style={{ marginBottom: '10px' }} />
            <div style={{ fontSize: '20px', fontWeight: '800', color }}>{loading ? '...' : value}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>{label}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(280px, 0.8fr)', gap: '16px' }} className="dashboard-grid">
        <section className="card" style={{ padding: '18px' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: '800' }}>Fast Actions</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            <button className="btn-primary" onClick={() => navigate('pos')} style={{ justifyContent: 'center', minHeight: '72px', fontSize: '16px' }}>
              <ShoppingCart size={20} /> Start Sale
            </button>
            <button className="btn-secondary" onClick={() => navigate('my-sales')} style={{ justifyContent: 'center', minHeight: '72px', fontSize: '16px' }}>
              <ClipboardList size={20} /> My Sales
            </button>
          </div>

          <div style={{
            marginTop: '16px', padding: '14px', borderRadius: '8px',
            background: 'rgba(0,214,143,0.08)', border: '1px solid rgba(0,214,143,0.2)',
          }}>
            <div style={{ fontSize: '13px', fontWeight: '800', color: 'var(--accent-green)', marginBottom: '4px' }}>Checkout focus</div>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Search medicine, tap product, confirm cash or M-Pesa, print receipt.
            </div>
          </div>

          {stats.lowStockCount > 0 && (
            <div style={{
              marginTop: '12px', display: 'flex', alignItems: 'center', gap: '8px',
              color: '#f59e0b', fontSize: '13px', fontWeight: '700',
            }}>
              <AlertTriangle size={16} /> {stats.lowStockCount} low-stock item(s). Notify the admin.
            </div>
          )}
        </section>

        <section className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--border)' }}>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800' }}>Recent Sales</h3>
          </div>
          {lastSale ? (
            <div>
              {stats.recentSales.map((sale) => (
                <div key={sale.id || sale._id || sale.receiptNumber} className="table-row" style={{ padding: '13px 18px', display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: '700' }}>{sale.receiptNumber || sale.clientId || 'Receipt pending'}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{formatDateTime(getSaleTime(sale))}</div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: '800', color: 'var(--accent-green)' }}>{formatKsh(sale.totalAmount)}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{sale.paymentMethod || 'cash'}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '42px 18px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <ReceiptText size={34} style={{ opacity: 0.25, marginBottom: '8px' }} />
              <p style={{ margin: 0, fontSize: '13px' }}>No sales recorded today</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
