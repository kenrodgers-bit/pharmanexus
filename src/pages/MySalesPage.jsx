import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../db/database.js';
import { formatKsh, formatDateTime } from '../utils/helpers';
import { ShoppingCart } from 'lucide-react';
import { startOfDay, endOfDay, subDays } from 'date-fns';
import { getSales, getSaleById } from '../api/sales.js';

export default function MySalesPage() {
  const { user } = useAuth();
  const [sales, setSales] = useState([]);
  const [items, setItems] = useState({});
  const [period, setPeriod] = useState('today');
  const [expanded, setExpanded] = useState(null);
  const [loading, setLoading] = useState(false);

  const getPeriodRange = useCallback(() => {
    const now = new Date();
    switch (period) {
      case 'today': return [startOfDay(now), endOfDay(now)];
      case 'week': return [startOfDay(subDays(now, 7)), endOfDay(now)];
      case 'month': return [startOfDay(subDays(now, 30)), endOfDay(now)];
      default: return [startOfDay(now), endOfDay(now)];
    }
  }, [period]);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const [start, end] = getPeriodRange();
      let filtered = [];
      try {
        filtered = await getSales({ from: start.toISOString(), to: end.toISOString() });
      } catch {
        const allSales = await db.sales.toArray();
        filtered = allSales.filter((sale) => {
          const saleTime = new Date(sale.createdAt || sale.timestamp || sale.updatedAt);
          const belongsToUser = String(sale.cashierId) === String(user.id) || sale.cashierName === user.name;
          return belongsToUser && saleTime >= start && saleTime <= end;
        });
      }
      filtered.sort((a, b) => new Date(b.createdAt || b.timestamp || b.updatedAt) - new Date(a.createdAt || a.timestamp || a.updatedAt));
      setSales(filtered);
    } catch {
      setSales([]);
    } finally {
      setLoading(false);
    }
  }, [getPeriodRange, user.id, user.name]);

  useEffect(() => { loadSales(); }, [loadSales]);

  const loadItems = async (saleId) => {
    if (items[saleId]) {
      setExpanded(expanded === saleId ? null : saleId);
      return;
    }
    try {
      const sale = await getSaleById(saleId);
      setItems((prev) => ({ ...prev, [saleId]: sale.items || [] }));
      setExpanded(saleId);
    } catch {
      const localItems = await db.saleItems.where('saleId').equals(saleId).toArray();
      setItems((prev) => ({ ...prev, [saleId]: localItems || [] }));
      setExpanded(localItems.length ? saleId : null);
    }
  };

  const totalRevenue = sales.reduce((s, x) => s + x.totalAmount, 0);
  const cashCount = sales.filter(s => s.paymentMethod === 'cash').length;
  const mpesaCount = sales.filter(s => s.paymentMethod === 'mpesa').length;

  return (
    <div style={{ padding: '24px' }} className="fade-in">
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>My Sales</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
          Your personal sales history
        </p>
      </div>

      {/* Period tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        {[{ id: 'today', label: 'Today' }, { id: 'week', label: 'Last 7 Days' }, { id: 'month', label: 'Last 30 Days' }].map(p => (
          <button key={p.id} onClick={() => setPeriod(p.id)} style={{
            padding: '8px 18px', borderRadius: '20px', border: `1px solid ${period === p.id ? 'transparent' : 'var(--border)'}`,
            background: period === p.id ? 'var(--accent-green)' : 'var(--bg-card)',
            color: period === p.id ? '#000' : 'var(--text-secondary)',
            fontSize: '13px', fontWeight: '700', cursor: 'pointer', transition: 'all 0.2s',
          }}>{p.label}</button>
        ))}
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '24px' }}>
        {[
          { label: 'Total Sales', value: formatKsh(totalRevenue), icon: '💰', color: '#00d68f' },
          { label: 'Transactions', value: sales.length, icon: '🛒', color: '#f59e0b' },
          { label: 'Cash / M-Pesa', value: `${cashCount} / ${mpesaCount}`, icon: '💳', color: '#8b5cf6' },
        ].map(s => (
          <div key={s.label} className="card" style={{ padding: '16px', borderTop: `2px solid ${s.color}` }}>
            <div style={{ fontSize: '20px', marginBottom: '6px' }}>{s.icon}</div>
            <div style={{ fontSize: '18px', fontWeight: '800', color: s.color }}>{s.value}</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Sales list */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700' }}>Transaction History</h3>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
            <div className="loading-spinner" style={{ margin: '0 auto 16px' }} />Loading...
          </div>
        ) : sales.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
            <ShoppingCart size={40} style={{ opacity: 0.2, marginBottom: '12px' }} />
            <p style={{ margin: 0 }}>No sales in this period</p>
          </div>
        ) : (
          sales.map(sale => (
            <div key={sale.id}>
              <div
                className="table-row"
                style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 20px', cursor: 'pointer' }}
                onClick={() => loadItems(sale.id)}
              >
                <div style={{
                  width: '40px', height: '40px', borderRadius: '12px', flexShrink: 0,
                  background: sale.paymentMethod === 'mpesa' ? 'rgba(0,214,143,0.15)' : 'rgba(59,130,246,0.15)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px',
                }}>
                  {sale.paymentMethod === 'mpesa' ? '📱' : '💵'}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '14px', fontWeight: '700' }}>{formatDateTime(sale.timestamp)}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', display: 'flex', gap: '12px' }}>
                    <span style={{ textTransform: 'uppercase', fontWeight: '600' }}>{sale.paymentMethod}</span>
                    {sale.receiptNumber && <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>{sale.receiptNumber}</span>}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--accent-green)' }}>{formatKsh(sale.totalAmount)}</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Receipt total</div>
                </div>
              </div>

              {expanded === sale.id && items[sale.id] && (
                <div style={{ background: 'var(--bg-secondary)', padding: '12px 20px 16px 74px', borderBottom: '1px solid var(--border)' }}>
                  {items[sale.id].map((item, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: '13px', borderBottom: i < items[sale.id].length - 1 ? '1px solid var(--border)' : 'none' }}>
                      <span>{item.productName} <span style={{ color: 'var(--text-muted)' }}>×{item.quantity}</span></span>
                      <span style={{ fontWeight: '700' }}>{formatKsh(item.subtotal)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
