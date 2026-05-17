import { useCallback, useEffect, useState } from 'react';
import { formatKsh, formatDateTime } from '../utils/helpers';
import { useApp } from '../context/AppContext';
import { format, subDays, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from 'date-fns';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { Download, FileText, Printer } from 'lucide-react';
import { downloadReportExport, getDailyReport, getSummaryReport } from '../api/reports.js';
import { getSales } from '../api/sales.js';

export default function ReportsPage() {
  const { notify } = useApp();
  const [period, setPeriod] = useState('today');
  const [summary, setSummary] = useState(null);
  const [cashierBreakdown, setCashierBreakdown] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [allSales, setAllSales] = useState([]);
  const [loading, setLoading] = useState(false);
  const [chartData, setChartData] = useState([]);

  const getPeriodRange = useCallback(() => {
    const now = new Date();
    switch (period) {
      case 'today': return [startOfDay(now), endOfDay(now)];
      case 'yesterday': return [startOfDay(subDays(now, 1)), endOfDay(subDays(now, 1))];
      case 'week': return [startOfWeek(now, { weekStartsOn: 1 }), endOfWeek(now, { weekStartsOn: 1 })];
      case 'month': return [startOfMonth(now), endOfMonth(now)];
      case '30days': return [startOfDay(subDays(now, 30)), endOfDay(now)];
      default: return [startOfDay(now), endOfDay(now)];
    }
  }, [period]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const [start, end] = getPeriodRange();
      const sales = await getSales({ from: start.toISOString(), to: end.toISOString() });
      setAllSales(sales);

      const totalRevenue = sales.reduce((s, x) => s + Number(x.totalAmount || 0), 0);
      const totalProfit = sales.reduce((s, x) => s + Number(x.profit || 0), 0);
      const avgSale = sales.length ? totalRevenue / sales.length : 0;
      const cashSales = sales.filter((s) => s.paymentMethod === 'cash').reduce((s, x) => s + Number(x.totalAmount || 0), 0);
      const mpesaSales = sales.filter((s) => s.paymentMethod === 'mpesa').reduce((s, x) => s + Number(x.totalAmount || 0), 0);
      const metrics = {
        totalRevenue,
        totalProfit,
        totalTransactions: sales.length,
        avgSale,
        cashSales,
        mpesaSales,
        margin: totalRevenue ? ((totalProfit / totalRevenue) * 100).toFixed(1) : 0,
      };

      const report = period === 'today' || period === 'yesterday'
        ? await getDailyReport(format(start, 'yyyy-MM-dd'))
        : await getSummaryReport(period === 'week' ? '7d' : period === 'month' ? '1m' : '30d');

      setSummary({ ...metrics, ...report });
      setCashierBreakdown(report.cashierBreakdown || report.cashierPerformance || []);
      setTopProducts(report.topProducts || report.bestSelling || []);

      const days = period === 'today' || period === 'yesterday' ? 1 : period === 'week' ? 7 : 30;
      const [rangeStart] = getPeriodRange();
      const cd = [];
      for (let i = 0; i < Math.min(days, 30); i++) {
        const d = new Date(rangeStart);
        d.setDate(d.getDate() + i);
        const ds = startOfDay(d).toISOString();
        const de = endOfDay(d).toISOString();
        const daySales = sales.filter((sale) => {
          const ts = new Date(sale.createdAt || sale.timestamp || sale.updatedAt).toISOString();
          return ts >= ds && ts <= de;
        });
        cd.push({
          label: format(d, days <= 7 ? 'EEE' : 'dd MMM'),
          sales: daySales.reduce((s, x) => s + Number(x.totalAmount || 0), 0),
          profit: daySales.reduce((s, x) => s + Number(x.profit || 0), 0),
          count: daySales.length,
        });
      }
      setChartData(cd);
    } catch (error) {
      console.error('Unable to load report data', error);
      setAllSales([]);
      setSummary(null);
      setCashierBreakdown([]);
      setTopProducts([]);
      setChartData([]);
    } finally {
      setLoading(false);
    }
  }, [getPeriodRange, period]);

  useEffect(() => { loadReport(); }, [loadReport]);

  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getFilename = (response, fallback) => {
    const disposition = response.headers?.['content-disposition'] || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    return match?.[1] || fallback;
  };

  const exportReportFile = async (fileFormat) => {
    try {
      const [start, end] = getPeriodRange();
      const response = await downloadReportExport({
        format: fileFormat,
        period,
        from: start.toISOString(),
        to: end.toISOString(),
      });
      const extension = fileFormat === 'docx' ? 'docx' : fileFormat;
      const fallback = `pharmanexus-${period}-${format(new Date(), 'yyyy-MM-dd')}.${extension}`;
      downloadBlob(response.data, getFilename(response, fallback));
      notify(`${fileFormat.toUpperCase()} report downloaded`, 'success');
    } catch (error) {
      notify(error?.response?.data?.error || error.message || 'Report export failed', 'error');
    }
  };

  const periods = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'week', label: 'This Week' },
    { id: 'month', label: 'This Month' },
    { id: '30days', label: 'Last 30 Days' },
  ];

  return (
    <div style={{ padding: '24px' }} className="fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>Sales Reports</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>Detailed analytics and performance insights</p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button className="btn-secondary" onClick={() => exportReportFile('csv')}><Download size={15} /> Export CSV</button>
          <button className="btn-secondary" onClick={() => exportReportFile('docx')}><FileText size={15} /> Export DOCX</button>
          <button className="btn-secondary" onClick={() => exportReportFile('pdf')}><Printer size={15} /> Export PDF</button>
        </div>
      </div>

      {/* Period tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', flexWrap: 'wrap' }}>
        {periods.map(p => (
          <button
            key={p.id}
            onClick={() => setPeriod(p.id)}
            style={{
              padding: '8px 18px', borderRadius: '20px', cursor: 'pointer',
              background: period === p.id ? 'var(--accent-green)' : 'var(--bg-card)',
              color: period === p.id ? '#000' : 'var(--text-secondary)',
              fontSize: '13px', fontWeight: '700',
              border: `1px solid ${period === p.id ? 'transparent' : 'var(--border)'}`,
              transition: 'all 0.2s',
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
          <div className="loading-spinner" style={{ margin: '0 auto 16px' }} />
          Loading report...
        </div>
      ) : (
        <>
          {/* Summary cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', marginBottom: '24px' }}>
            {[
              { label: 'Total Revenue', value: formatKsh(summary?.totalRevenue), icon: '💰', color: '#00d68f' },
              { label: 'Total Profit', value: formatKsh(summary?.totalProfit), icon: '📈', color: '#3b82f6' },
              { label: 'Transactions', value: summary?.totalTransactions, icon: '🛒', color: '#f59e0b' },
              { label: 'Avg Sale Value', value: formatKsh(summary?.avgSale), icon: '📊', color: '#8b5cf6' },
              { label: 'Profit Margin', value: `${summary?.margin}%`, icon: '📉', color: '#ec4899' },
              { label: 'M-Pesa', value: formatKsh(summary?.mpesaSales), icon: '📱', color: '#06b6d4' },
            ].map(s => (
              <div key={s.label} className="card" style={{ padding: '16px', borderTop: `2px solid ${s.color}` }}>
                <div style={{ fontSize: '20px', marginBottom: '8px' }}>{s.icon}</div>
                <div style={{ fontSize: '18px', fontWeight: '800', color: s.color }}>{s.value}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* Chart */}
          {chartData.length > 1 && (
            <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
              <h3 style={{ margin: '0 0 20px', fontSize: '16px', fontWeight: '700' }}>Revenue & Profit Trend</h3>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="gs" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00d68f" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#00d68f" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={v => `${v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v}`} />
                  <Tooltip contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px', fontSize: '12px' }} formatter={v => formatKsh(v)} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area type="monotone" dataKey="sales" name="Revenue" stroke="#00d68f" strokeWidth={2.5} fill="url(#gs)" />
                  <Area type="monotone" dataKey="profit" name="Profit" stroke="#3b82f6" strokeWidth={2.5} fill="url(#gp)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
            {/* Cashier breakdown */}
            <div className="card" style={{ padding: '24px' }}>
              <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: '700' }}>Cashier Performance</h3>
              {cashierBreakdown.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No data</div>
              ) : cashierBreakdown.map((c, i) => {
                const max = cashierBreakdown[0].total;
                return (
                  <div key={c.name} style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <div>
                        <span style={{ fontSize: '13px', fontWeight: '700' }}>{c.name}</span>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)', marginLeft: '8px' }}>{c.count} sales</span>
                      </div>
                      <span style={{ fontSize: '13px', fontWeight: '800', color: 'var(--accent-green)' }}>{formatKsh(c.total)}</span>
                    </div>
                    <div className="progress-bar">
                      <div className="progress-fill" style={{ width: `${(c.total / max) * 100}%`, background: ['#00d68f', '#3b82f6', '#f59e0b', '#8b5cf6'][i % 4] }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Top products */}
            <div className="card" style={{ padding: '24px' }}>
              <h3 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: '700' }}>Top Products</h3>
              {topProducts.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No data</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                  {topProducts.slice(0, 7).map((p, i) => (
                    <div key={p.name} className="table-row" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 0' }}>
                      <span style={{
                        width: '22px', height: '22px', borderRadius: '6px', flexShrink: 0,
                        background: ['#00d68f20', '#3b82f620', '#f59e0b20', '#8b5cf620', '#ef444420'][i % 5],
                        color: ['#00d68f', '#3b82f6', '#f59e0b', '#8b5cf6', '#ef4444'][i % 5],
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '11px', fontWeight: '800',
                      }}>{i + 1}</span>
                      <span style={{ flex: 1, fontSize: '13px', fontWeight: '500', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--accent-green)' }}>{formatKsh(p.revenue)}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{p.qty} units</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent sales table */}
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700' }}>Transaction History</h3>
              <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{allSales.length} records</span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-secondary)' }}>
                    {['Date & Time', 'Cashier', 'Amount', 'Profit', 'Payment', 'Receipt'].map(h => (
                      <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {allSales.slice(0, 50).map(sale => (
                    <tr key={sale.id} className="table-row">
                      <td style={{ padding: '12px 16px', fontSize: '13px' }}>{formatDateTime(sale.timestamp)}</td>
                      <td style={{ padding: '12px 16px', fontSize: '13px', fontWeight: '600' }}>{sale.cashierName}</td>
                      <td style={{ padding: '12px 16px', fontSize: '13px', fontWeight: '700', color: 'var(--accent-green)' }}>{formatKsh(sale.totalAmount)}</td>
                      <td style={{ padding: '12px 16px', fontSize: '13px', color: '#3b82f6', fontWeight: '600' }}>{formatKsh(sale.profit || 0)}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span className={`badge ${sale.paymentMethod === 'mpesa' ? 'badge-green' : 'badge-blue'}`}>
                          {sale.paymentMethod === 'mpesa' ? '📱 M-Pesa' : '💵 Cash'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>{sale.receiptNumber || '-'}</td>
                    </tr>
                  ))}
                  {allSales.length === 0 && (
                    <tr><td colSpan={6} style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>No sales in this period</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
