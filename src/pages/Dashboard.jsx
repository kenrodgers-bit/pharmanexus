import { useEffect, useState } from 'react';
import { db } from '../db/database';
import { formatKsh, formatDateTime, isLowStock, isExpired, isExpiringSoon } from '../utils/helpers';
import { useAuth } from '../context/AuthContext';
import { getDashboardOverview } from '../api/dashboard.js';
import {
  TrendingUp, TrendingDown, Package,
  Users, DollarSign, Activity, ArrowUpRight
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';

export default function Dashboard({ navigate }) {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [stats, setStats] = useState(null);
  const [salesChart, setSalesChart] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [recentSales, setRecentSales] = useState([]);
  const [cashierStats, setCashierStats] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadDashboard(); loadOverview(); }, []);

  const loadOverview = async () => {
    try {
      const data = await getDashboardOverview();
      setOverview(data);
    } catch (error) {
      console.warn('Unable to fetch backend overview', error);
    }
  };

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const today = new Date();
      const todayStart = startOfDay(today).toISOString();
      const todayEnd = endOfDay(today).toISOString();

      const todaySales = await db.sales
        .where('timestamp').between(todayStart, todayEnd).toArray();

      const todayTotal = todaySales.reduce((s, x) => s + x.totalAmount, 0);
      const todayProfit = todaySales.reduce((s, x) => s + (x.profit || 0), 0);

      const yesterday = subDays(today, 1);
      const yStart = startOfDay(yesterday).toISOString();
      const yEnd = endOfDay(yesterday).toISOString();
      const yesterdaySales = await db.sales.where('timestamp').between(yStart, yEnd).toArray();
      const yesterdayTotal = yesterdaySales.reduce((s, x) => s + x.totalAmount, 0);

      const products = await db.products.toArray();
      const lowStockProducts = products.filter(p => isLowStock(p.quantity, p.minStock || 10));
      const expiredProducts = products.filter(p => isExpired(p.expiryDate));
      const expiringSoon = products.filter(p => isExpiringSoon(p.expiryDate, 90));

      const totalStockValue = products.reduce((s, p) => s + (p.quantity * p.buyingPrice), 0);

      const users = await db.users.where('role').equals('cashier').toArray();

      // Sales chart for last 7 days
      const chartData = [];
      for (let i = 6; i >= 0; i--) {
        const d = subDays(today, i);
        const ds = startOfDay(d).toISOString();
        const de = endOfDay(d).toISOString();
        const daySales = await db.sales.where('timestamp').between(ds, de).toArray();
        const dayTotal = daySales.reduce((s, x) => s + x.totalAmount, 0);
        const dayProfit = daySales.reduce((s, x) => s + (x.profit || 0), 0);
        chartData.push({
          day: format(d, 'EEE'),
          sales: dayTotal,
          profit: dayProfit,
          transactions: daySales.length,
        });
      }
      setSalesChart(chartData);

      // Top products from today's sale items
      const allItems = await db.saleItems.toArray();
      const productMap = {};
      allItems.forEach(item => {
        if (!productMap[item.productName]) productMap[item.productName] = { name: item.productName, qty: 0, revenue: 0 };
        productMap[item.productName].qty += item.quantity;
        productMap[item.productName].revenue += item.subtotal;
      });
      const sorted = Object.values(productMap).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
      setTopProducts(sorted);

      // Recent sales
      const recent = await db.sales.orderBy('timestamp').reverse().limit(8).toArray();
      setRecentSales(recent);

      // Cashier stats today
      const cashierMap = {};
      todaySales.forEach(s => {
        if (!cashierMap[s.cashierName]) cashierMap[s.cashierName] = { name: s.cashierName, total: 0, count: 0 };
        cashierMap[s.cashierName].total += s.totalAmount;
        cashierMap[s.cashierName].count += 1;
      });
      setCashierStats(Object.values(cashierMap).sort((a, b) => b.total - a.total));

      const trend = yesterdayTotal > 0 ? ((todayTotal - yesterdayTotal) / yesterdayTotal * 100).toFixed(1) : null;

      setStats({
        todayTotal, todayProfit, todayTransactions: todaySales.length,
        yesterdayTotal, trend,
        totalProducts: products.length,
        lowStockCount: lowStockProducts.length,
        expiredCount: expiredProducts.length,
        expiringSoonCount: expiringSoon.length,
        totalStockValue,
        cashierCount: users.length,
        activeCashiers: users.filter(u => u.active).length,
      });
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh', flexDirection: 'column', gap: '16px' }}>
      <div className="loading-spinner" />
      <p style={{ color: 'var(--text-secondary)' }}>Loading dashboard...</p>
    </div>
  );

  const pieColors = ['#00d68f', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'];

  return (
    <div style={{ padding: '24px', maxWidth: '1400px' }} className="fade-in">
      {/* Welcome */}
      <div style={{ marginBottom: '28px' }}>
        <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '800' }}>
          Good {new Date().getHours() < 12 ? 'Morning' : new Date().getHours() < 17 ? 'Afternoon' : 'Evening'}, {user?.name?.split(' ')[0]} 👋
        </h2>
        <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '14px' }}>
          Here's what's happening at your chemist today
        </p>
        {overview && (
          <div style={{ marginTop: '12px', fontSize: '13px', color: 'var(--text-secondary)' }}>
            Live backend overview: {overview.salesCount} sales, {overview.productCount} products, {overview.lowStock} low stock, {overview.expiredCount} expired
          </div>
        )}
      </div>

      {/* Stat Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <StatCard
          title="Today's Sales" value={formatKsh(stats?.todayTotal)}
          icon={<DollarSign size={20} />} color="green"
          trend={stats?.trend ? `${stats.trend > 0 ? '+' : ''}${stats.trend}% vs yesterday` : null}
          trendUp={stats?.trend > 0}
          sub={`${stats?.todayTransactions} transactions`}
          onClick={() => navigate('reports')}
        />
        <StatCard
          title="Today's Profit" value={formatKsh(stats?.todayProfit)}
          icon={<TrendingUp size={20} />} color="blue"
          sub={`${stats?.todayProfit > 0 ? ((stats.todayProfit / stats.todayTotal) * 100).toFixed(0) : 0}% margin`}
          onClick={() => navigate('reports')}
        />
        <StatCard
          title="Stock Value" value={formatKsh(stats?.totalStockValue)}
          icon={<Package size={20} />} color="purple"
          sub={`${stats?.totalProducts} products`}
          onClick={() => navigate('stock')}
        />
        <StatCard
          title="Active Staff" value={stats?.activeCashiers}
          icon={<Users size={20} />} color="orange"
          sub={`of ${stats?.cashierCount} cashiers`}
          onClick={() => navigate('staff')}
        />
      </div>

      {/* Alert row */}
      {(stats?.lowStockCount > 0 || stats?.expiredCount > 0) && (
        <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
          {stats?.lowStockCount > 0 && (
            <AlertBanner
              icon="⚠️"
              text={`${stats.lowStockCount} products are running low on stock`}
              color="#f59e0b"
              onClick={() => navigate('alerts')}
            />
          )}
          {stats?.expiredCount > 0 && (
            <AlertBanner
              icon="🚨"
              text={`${stats.expiredCount} products have expired`}
              color="#ef4444"
              onClick={() => navigate('alerts')}
            />
          )}
          {stats?.expiringSoonCount > 0 && (
            <AlertBanner
              icon="⏰"
              text={`${stats.expiringSoonCount} products expiring within 90 days`}
              color="#3b82f6"
              onClick={() => navigate('alerts')}
            />
          )}
        </div>
      )}

      {/* Charts row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '16px', marginBottom: '24px' }}>
        {/* Area chart */}
        <div className="card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700' }}>Sales & Profit Trend</h3>
              <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-secondary)' }}>Last 7 days</p>
            </div>
            <div style={{ display: 'flex', gap: '16px', fontSize: '12px' }}>
              <span style={{ color: '#00d68f', fontWeight: '600' }}>● Sales</span>
              <span style={{ color: '#3b82f6', fontWeight: '600' }}>● Profit</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={salesChart}>
              <defs>
                <linearGradient id="cSales" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00d68f" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#00d68f" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="cProfit" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="day" tick={{ fill: 'var(--text-muted)', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `${v/1000}k`} />
              <Tooltip
                contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px', fontSize: '13px' }}
                formatter={(v) => [formatKsh(v)]}
              />
              <Area type="monotone" dataKey="sales" stroke="#00d68f" strokeWidth={2.5} fill="url(#cSales)" />
              <Area type="monotone" dataKey="profit" stroke="#3b82f6" strokeWidth={2.5} fill="url(#cProfit)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Top products pie */}
        <div className="card" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: '700' }}>Top Products</h3>
          {topProducts.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <PieChart>
                  <Pie data={topProducts} dataKey="revenue" nameKey="name" cx="50%" cy="50%" outerRadius={65} paddingAngle={3}>
                    {topProducts.map((_, i) => <Cell key={i} fill={pieColors[i % pieColors.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => [formatKsh(v), 'Revenue']} contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px', fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                {topProducts.slice(0, 4).map((p, i) => (
                  <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                    <div style={{ width: '8px', height: '8px', borderRadius: '2px', background: pieColors[i], flexShrink: 0 }} />
                    <span style={{ flex: 1, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                    <span style={{ fontWeight: '700', color: 'var(--text-primary)', flexShrink: 0 }}>{formatKsh(p.revenue)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)' }}>No sales data yet</div>
          )}
        </div>
      </div>

      {/* Bottom row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
        {/* Recent sales */}
        <div className="card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700' }}>Recent Sales</h3>
            <button onClick={() => navigate('reports')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-green)', fontSize: '13px', fontWeight: '600' }}>
              View All →
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
            {recentSales.slice(0, 6).map(sale => (
              <div key={sale.id} className="table-row" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 0' }}>
                <div style={{
                  width: '34px', height: '34px', borderRadius: '10px',
                  background: sale.paymentMethod === 'mpesa' ? 'rgba(0,214,143,0.15)' : 'rgba(59,130,246,0.15)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', flexShrink: 0,
                }}>
                  {sale.paymentMethod === 'mpesa' ? '📱' : '💵'}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)' }}>{sale.cashierName}</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{formatDateTime(sale.timestamp)}</div>
                </div>
                <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--accent-green)', flexShrink: 0 }}>
                  {formatKsh(sale.totalAmount)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Cashier performance */}
        <div className="card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700' }}>Today's Cashiers</h3>
            <button onClick={() => navigate('staff')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-green)', fontSize: '13px', fontWeight: '600' }}>
              Manage →
            </button>
          </div>
          {cashierStats.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)' }}>
              <Activity size={32} style={{ marginBottom: '8px', opacity: 0.4 }} />
              <p style={{ margin: 0 }}>No sales recorded today</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {cashierStats.map((c, i) => {
                const maxTotal = cashierStats[0]?.total || 1;
                const pct = (c.total / maxTotal) * 100;
                return (
                  <div key={c.name}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: '600' }}>{c.name}</span>
                      <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{c.count} sales</span>
                        <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--accent-green)' }}>{formatKsh(c.total)}</span>
                      </div>
                    </div>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${pct}%`, background: i === 0 ? '#00d68f' : '#3b82f6' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, color, trend, trendUp, sub, onClick }) {
  const colors = { green: '#00d68f', blue: '#3b82f6', orange: '#f59e0b', purple: '#8b5cf6' };
  const c = colors[color] || colors.green;
  return (
    <div
      className={`stat-card ${color}`}
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
        <div style={{
          width: '44px', height: '44px', borderRadius: '12px',
          background: `${c}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: c,
        }}>
          {icon}
        </div>
        <ArrowUpRight size={16} style={{ color: 'var(--text-muted)' }} />
      </div>
      <div style={{ fontSize: '26px', fontWeight: '800', lineHeight: 1, marginBottom: '4px', animation: 'countUp 0.5s ease' }}>
        {value}
      </div>
      <div style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: '500' }}>{title}</div>
      {(trend || sub) && (
        <div style={{ marginTop: '8px', display: 'flex', gap: '8px', alignItems: 'center' }}>
          {trend && (
            <span style={{ fontSize: '12px', fontWeight: '700', color: trendUp ? '#00d68f' : '#ef4444', display: 'flex', alignItems: 'center', gap: '2px' }}>
              {trendUp ? <TrendingUp size={12} /> : <TrendingDown size={12} />} {trend}
            </span>
          )}
          {sub && <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{sub}</span>}
        </div>
      )}
    </div>
  );
}

function AlertBanner({ icon, text, color, onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        flex: 1, minWidth: '200px', display: 'flex', alignItems: 'center', gap: '10px',
        padding: '12px 16px', borderRadius: '12px', cursor: 'pointer',
        background: `${color}15`, border: `1px solid ${color}40`,
        transition: 'all 0.2s',
      }}
      onMouseEnter={e => e.currentTarget.style.background = `${color}25`}
      onMouseLeave={e => e.currentTarget.style.background = `${color}15`}
    >
      <span style={{ fontSize: '18px' }}>{icon}</span>
      <span style={{ fontSize: '13px', fontWeight: '600', color }}>{text}</span>
      <ArrowUpRight size={14} style={{ marginLeft: 'auto', color, opacity: 0.7 }} />
    </div>
  );
}
