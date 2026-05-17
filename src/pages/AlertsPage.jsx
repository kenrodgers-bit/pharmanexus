import { useEffect, useState } from 'react';
import { getProducts } from '../api/products.js';
import { formatKsh, formatDate, isExpired, isExpiringSoon, isLowStock, daysUntilExpiry } from '../utils/helpers';
import { AlertTriangle, Clock, TrendingDown } from 'lucide-react';

export default function AlertsPage({ navigate }) {
  const [products, setProducts] = useState([]);
  const [tab, setTab] = useState('lowstock');

  useEffect(() => {
    const loadProducts = async () => {
      const products = await getProducts();
      setProducts(products);
    };
    loadProducts();
  }, []);

  const lowStock = products.filter(p => isLowStock(p.quantity, p.minStock || 10) && !isExpired(p.expiryDate));
  const expired = products.filter(p => isExpired(p.expiryDate));
  const expiringSoon = products.filter(p => isExpiringSoon(p.expiryDate, 90) && !isExpired(p.expiryDate));

  const tabs = [
    { id: 'lowstock', label: 'Low Stock', count: lowStock.length, color: '#f59e0b', icon: TrendingDown },
    { id: 'expired', label: 'Expired', count: expired.length, color: '#ef4444', icon: AlertTriangle },
    { id: 'expiring', label: 'Expiring Soon', count: expiringSoon.length, color: '#3b82f6', icon: Clock },
  ];

  const currentList = tab === 'lowstock' ? lowStock : tab === 'expired' ? expired : expiringSoon;

  return (
    <div style={{ padding: '24px' }} className="fade-in">
      <div style={{ marginBottom: '24px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>Alerts & Notifications</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
          {lowStock.length + expired.length + expiringSoon.length} total alerts require attention
        </p>
      </div>

      {/* Alert summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
        {tabs.map(t => {
          const Icon = t.icon;
          return (
            <div
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                padding: '20px', borderRadius: '16px', cursor: 'pointer',
                background: tab === t.id ? `${t.color}15` : 'var(--bg-card)',
                border: `1px solid ${tab === t.id ? t.color + '60' : 'var(--border)'}`,
                transition: 'all 0.2s',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <Icon size={20} color={t.color} />
                <span style={{ fontSize: '24px', fontWeight: '800', color: t.color }}>{t.count}</span>
              </div>
              <div style={{ fontSize: '13px', fontWeight: '700', color: tab === t.id ? t.color : 'var(--text-secondary)' }}>{t.label}</div>
            </div>
          );
        })}
      </div>

      {/* List */}
      {currentList.length === 0 ? (
        <div className="card" style={{ padding: '60px', textAlign: 'center' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>✅</div>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '700' }}>All Clear!</h3>
          <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)' }}>No {tab === 'lowstock' ? 'low stock' : tab === 'expired' ? 'expired' : 'expiring soon'} products</p>
        </div>
      ) : (
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700' }}>
              {tab === 'lowstock' ? '⚠️ Low Stock Products' : tab === 'expired' ? '🚨 Expired Products' : '⏰ Expiring Within 90 Days'}
            </h3>
            <button
              onClick={() => navigate('stock')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-green)', fontSize: '13px', fontWeight: '600' }}
            >
              Manage Stock →
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px', padding: '16px' }}>
            {currentList.map(p => {
              const days = daysUntilExpiry(p.expiryDate);
              return (
                <div key={p.id} style={{
                  padding: '16px', borderRadius: '14px',
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                  transition: 'all 0.2s',
                }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--border-light)'}
                  onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '12px' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(245,158,11,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', flexShrink: 0 }}>
                      💊
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '14px', fontWeight: '700', lineHeight: 1.3 }}>{p.name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>{p.category}</div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div style={{ background: 'var(--bg-card)', padding: '10px', borderRadius: '10px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>Stock</div>
                      <div style={{ fontSize: '16px', fontWeight: '800', color: tab === 'lowstock' ? '#f59e0b' : 'var(--text-primary)' }}>
                        {p.quantity}
                      </div>
                      <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{p.unitType}(s)</div>
                    </div>
                    <div style={{ background: 'var(--bg-card)', padding: '10px', borderRadius: '10px' }}>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>Expiry</div>
                      <div style={{ fontSize: '13px', fontWeight: '700', color: tab === 'expired' ? '#ef4444' : tab === 'expiring' ? '#f59e0b' : 'var(--text-primary)' }}>
                        {formatDate(p.expiryDate)}
                      </div>
                      {days !== null && (
                        <div style={{ fontSize: '10px', color: days < 0 ? '#ef4444' : '#f59e0b', fontWeight: '700' }}>
                          {days < 0 ? `${Math.abs(days)}d ago` : `${days}d left`}
                        </div>
                      )}
                    </div>
                  </div>

                  {tab === 'lowstock' && (
                    <div style={{ marginTop: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '11px', color: 'var(--text-muted)' }}>
                        <span>Stock level</span><span>Min: {p.minStock}</span>
                      </div>
                      <div className="progress-bar">
                        <div className="progress-fill" style={{
                          width: `${Math.min((p.quantity / (p.minStock || 10)) * 100, 100)}%`,
                          background: p.quantity === 0 ? '#ef4444' : '#f59e0b'
                        }} />
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Value: {formatKsh(p.quantity * p.buyingPrice)}</span>
                    <span>Batch: {p.batchNumber || '-'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
