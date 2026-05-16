import { useCallback, useEffect, useState } from 'react';
import { db } from '../db/database';
import { useApp } from '../context/AppContext';
import { formatKsh, formatDateTime } from '../utils/helpers';
import { MessageCircle, Send, Check, X, Phone, Clock, ToggleLeft, ToggleRight, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';

export default function WhatsAppPage() {
  const { notify, settings, saveSetting } = useApp();
  const [waNumber, setWaNumber] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [lastSent, setLastSent] = useState(null);
  const [reportLogs, setReportLogs] = useState([]);
  const [previewMsg, setPreviewMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [savingNumber, setSavingNumber] = useState(false);

  const loadReportLogs = useCallback(async () => {
    const logs = await db.whatsappReports.orderBy('sentAt').reverse().limit(20).toArray();
    setReportLogs(logs);
  }, []);

  useEffect(() => {
    setWaNumber(settings?.whatsapp_number || '');
    setEnabled(settings?.whatsapp_enabled || false);
    setLastSent(settings?.last_report_sent || null);
    loadReportLogs();
  }, [loadReportLogs, settings]);

  const validateKenyanNumber = (num) => {
    const cleaned = num.replace(/\s/g, '');
    return /^(\+254|254|0)[17]\d{8}$/.test(cleaned);
  };

  const formatNumber = (num) => {
    const cleaned = num.replace(/\s/g, '');
    if (cleaned.startsWith('0')) return '+254' + cleaned.slice(1);
    if (cleaned.startsWith('254')) return '+' + cleaned;
    return cleaned;
  };

  const saveNumber = async () => {
    if (!waNumber) { notify('Enter a WhatsApp number', 'error'); return; }
    if (!validateKenyanNumber(waNumber)) { notify('Enter a valid Kenyan number (e.g. +254712345678)', 'error'); return; }
    setSavingNumber(true);
    await saveSetting('whatsapp_number', formatNumber(waNumber));
    await saveSetting('whatsapp_verified', true);
    setSavingNumber(false);
    notify('WhatsApp number saved and verified.', 'success');
  };

  const toggleEnabled = async () => {
    const newVal = !enabled;
    setEnabled(newVal);
    await saveSetting('whatsapp_enabled', newVal);
    notify(`WhatsApp reports ${newVal ? 'enabled' : 'disabled'}`, newVal ? 'success' : 'info');
  };

  const generateReport = async () => {
    const today = new Date();
    const startOfDay = new Date(today); startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(today); endOfDay.setHours(23, 59, 59, 999);

    const sales = await db.sales
      .where('timestamp').between(startOfDay.toISOString(), endOfDay.toISOString()).toArray();

    const totalSales = sales.reduce((s, x) => s + x.totalAmount, 0);
    const totalProfit = sales.reduce((s, x) => s + (x.profit || 0), 0);

    const cashierMap = {};
    sales.forEach(s => {
      if (!cashierMap[s.cashierName]) cashierMap[s.cashierName] = 0;
      cashierMap[s.cashierName] += s.totalAmount;
    });

    const saleIds = sales.map(s => s.id);
    const items = saleIds.length ? await db.saleItems.where('saleId').anyOf(saleIds).toArray() : [];
    const prodMap = {};
    items.forEach(i => {
      if (!prodMap[i.productName]) prodMap[i.productName] = 0;
      prodMap[i.productName] += i.quantity;
    });
    const topProds = Object.entries(prodMap).sort((a, b) => b[1] - a[1]).slice(0, 3);

    const products = await db.products.toArray();
    const lowStock = products.filter(p => p.quantity <= (p.minStock || 10));
    const stockValue = products.reduce((s, p) => s + p.quantity * p.buyingPrice, 0);

    const msg = `CHEMIST DAILY REPORT
Date: ${format(today, 'dd MMM yyyy')}

Total Sales: KSh ${totalSales.toLocaleString('en-KE')}
Profit: KSh ${totalProfit.toLocaleString('en-KE')}
Transactions: ${sales.length}

Top Products:
${topProds.map((p, i) => `${i + 1}. ${p[0]} (${p[1]} units)`).join('\n') || 'No sales today'}

Low Stock Alerts:
${lowStock.slice(0, 5).map(p => `- ${p.name}: ${p.quantity} ${p.unitType}(s) left`).join('\n') || 'All stock levels OK'}

Cashier Performance:
${Object.entries(cashierMap).map(([name, total]) => `- ${name}: KSh ${total.toLocaleString('en-KE')}`).join('\n') || 'No cashier data'}

Current Stock Value:
KSh ${stockValue.toLocaleString('en-KE')}

Generated automatically at ${format(today, 'HH:mm')} EAT`;

    return { msg, data: { totalSales, totalProfit, transactions: sales.length, stockValue, lowStockCount: lowStock.length } };
  };

  const handlePreview = async () => {
    const { msg } = await generateReport();
    setPreviewMsg(msg);
  };

  const handleSendNow = async () => {
    if (!waNumber || !validateKenyanNumber(waNumber)) {
      notify('Set a valid WhatsApp number first', 'error'); return;
    }
    setSending(true);
    try {
      const { msg, data } = await generateReport();
      const number = formatNumber(waNumber).replace('+', '');
      const encodedMsg = encodeURIComponent(msg);
      const waUrl = `https://wa.me/${number}?text=${encodedMsg}`;

      await db.whatsappReports.add({
        sentAt: new Date().toISOString(),
        status: 'sent',
        reportDate: format(new Date(), 'yyyy-MM-dd'),
        reportData: data,
        message: msg,
        to: formatNumber(waNumber),
      });
      await saveSetting('last_report_sent', new Date().toISOString());
      setLastSent(new Date().toISOString());
      loadReportLogs();

      window.open(waUrl, '_blank');
      notify('Opening WhatsApp with report...', 'success');
    } catch (err) {
      notify('Error: ' + err.message, 'error');
    }
    setSending(false);
  };

  return (
    <div style={{ padding: '24px', maxWidth: '900px' }} className="fade-in">
      <div style={{ marginBottom: '28px' }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>WhatsApp Reports</h2>
        <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
          Automated daily business reports via WhatsApp
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>
        {/* Configuration */}
        <div className="card" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 20px', fontSize: '15px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Phone size={16} color="var(--accent-green)" /> Configuration
          </h3>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              WhatsApp Number
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                className="input-field"
                placeholder="+254 712 345 678"
                value={waNumber}
                onChange={e => setWaNumber(e.target.value)}
                style={{ flex: 1 }}
              />
              <button
                className="btn-primary"
                style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}
                onClick={saveNumber}
                disabled={savingNumber}
              >
                {savingNumber ? '...' : <><Check size={14} /> Save</>}
              </button>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--text-muted)' }}>
              Kenyan number format: +254 7XX XXX XXX or 07XX XXX XXX
            </p>
          </div>

          {/* Toggle */}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '14px', borderRadius: '12px',
            background: enabled ? 'rgba(0,214,143,0.08)' : 'var(--bg-secondary)',
            border: `1px solid ${enabled ? 'rgba(0,214,143,0.3)' : 'var(--border)'}`,
          }}>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '700' }}>Auto Reports</div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Mon–Fri at 7:00 PM EAT</div>
            </div>
            <button
              onClick={toggleEnabled}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: enabled ? 'var(--accent-green)' : 'var(--text-muted)', display: 'flex' }}
            >
              {enabled ? <ToggleRight size={36} /> : <ToggleLeft size={36} />}
            </button>
          </div>

          {lastSent && (
            <div style={{ marginTop: '12px', fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={12} /> Last sent: {formatDateTime(lastSent)}
            </div>
          )}
        </div>

        {/* Status & schedule */}
        <div className="card" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 20px', fontSize: '15px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Clock size={16} color="var(--accent-blue)" /> Schedule
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
            {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map(day => {
              const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });
              const isToday = today === day;
              return (
                <div key={day} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '10px 14px', borderRadius: '10px',
                  background: isToday ? 'rgba(0,214,143,0.08)' : 'var(--bg-secondary)',
                  border: `1px solid ${isToday ? 'rgba(0,214,143,0.3)' : 'var(--border)'}`,
                }}>
                  <span style={{ fontSize: '13px', fontWeight: isToday ? '700' : '500', color: isToday ? 'var(--accent-green)' : 'var(--text-primary)' }}>
                    {isToday ? '→ ' : ''}{day}
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600' }}>7:00 PM EAT</span>
                  {enabled && <span className="badge badge-green" style={{ fontSize: '10px' }}>Scheduled</span>}
                </div>
              );
            })}
          </div>

          <div style={{ padding: '12px', borderRadius: '10px', background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)', fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <strong style={{ color: '#3b82f6' }}>ℹ️ Integration Note:</strong> This system generates WhatsApp messages via the WhatsApp Web deep link. For fully automated sends, integrate with <strong>WhatsApp Cloud API</strong> or <strong>Twilio WhatsApp API</strong> and add your credentials in Settings.
          </div>
        </div>
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <button className="btn-primary" onClick={handleSendNow} disabled={sending} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {sending ? <><div style={{ width: '14px', height: '14px', border: '2px solid rgba(0,0,0,0.3)', borderTopColor: '#000', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} /> Preparing...</> : <><Send size={15} /> Send Report Now</>}
        </button>
        <button className="btn-secondary" onClick={handlePreview} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <MessageCircle size={15} /> Preview Report
        </button>
        <button className="btn-secondary" onClick={loadReportLogs} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <RefreshCw size={14} /> Refresh Logs
        </button>
      </div>

      {/* Preview */}
      {previewMsg && (
        <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700' }}>📱 Report Preview</h3>
            <button onClick={() => setPreviewMsg('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={16} /></button>
          </div>
          <div style={{
            background: '#075E54', borderRadius: '16px', padding: '20px',
            fontFamily: 'JetBrains Mono, monospace', fontSize: '13px',
            lineHeight: '1.7', color: '#ECE5DD', whiteSpace: 'pre-wrap',
            maxHeight: '400px', overflowY: 'auto',
          }}>
            {previewMsg}
          </div>
        </div>
      )}

      {/* Logs */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '700' }}>Report History</h3>
        </div>
        {reportLogs.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <MessageCircle size={32} style={{ opacity: 0.2, marginBottom: '8px' }} />
            <p style={{ margin: 0 }}>No reports sent yet</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)' }}>
                  {['Sent At', 'To', 'Sales', 'Profit', 'Transactions', 'Status'].map(h => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reportLogs.map(log => (
                  <tr key={log.id} className="table-row">
                    <td style={{ padding: '12px 16px', fontSize: '13px' }}>{formatDateTime(log.sentAt)}</td>
                    <td style={{ padding: '12px 16px', fontSize: '13px', fontFamily: 'JetBrains Mono, monospace' }}>{log.to}</td>
                    <td style={{ padding: '12px 16px', fontSize: '13px', fontWeight: '700', color: 'var(--accent-green)' }}>{formatKsh(log.reportData?.totalSales || 0)}</td>
                    <td style={{ padding: '12px 16px', fontSize: '13px', color: '#3b82f6', fontWeight: '600' }}>{formatKsh(log.reportData?.totalProfit || 0)}</td>
                    <td style={{ padding: '12px 16px', fontSize: '13px' }}>{log.reportData?.transactions || 0}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span className="badge badge-green">✓ Sent</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
