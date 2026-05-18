import { useCallback, useEffect, useState } from 'react';
import { db } from '../db/database';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { createProduct, deleteProduct, getProducts, updateProduct } from '../api/products.js';
import { formatKsh, formatDate, isExpired, isExpiringSoon, isLowStock, daysUntilExpiry, getCategoryColor } from '../utils/helpers';
import { Plus, Search, Edit3, Trash2, Package, X, Check } from 'lucide-react';

const UNIT_TYPES = ['tablet', 'capsule', 'bottle', 'syrup', 'sachet', 'tube', 'vial', 'strip', 'box', 'injection', 'cream', 'drops'];
const CATEGORIES = ['Analgesics', 'Antibiotics', 'Antihistamines', 'Antifungals', 'Anthelmintics', 'Cardiovascular', 'Dermatology', 'Diabetes', 'Gastro', 'IV Fluids', 'NSAIDs', 'Rehydration', 'Vitamins', 'Other'];

const EMPTY = { name: '', category: '', sku: '', buyingPrice: '', sellingPrice: '', quantity: '', unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '', batchNumber: '', supplier: '', minStock: 10, active: true };
const isMongoId = (id) => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
const shouldUseLocalFallback = (error) =>
  !navigator.onLine || !error?.response || error.response.status === 404 || error.response.status >= 500;

export default function StockPage() {
  const { user } = useAuth();
  const { notify } = useApp();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [sortBy, setSortBy] = useState('name');

  const loadProducts = useCallback(async () => {
    try {
      const apiProducts = await getProducts();
      setProducts(apiProducts);
      await db.products.clear();
      if (apiProducts.length) {
        await db.products.bulkPut(apiProducts.map((product) => ({ ...product, synced: true })));
      }
    } catch {
      const all = await db.products.toArray();
      setProducts(all);
    }
  }, []);

  useEffect(() => { loadProducts(); }, [loadProducts]);

  const filtered = products.filter(p => {
    const s = search.toLowerCase();
    const matchSearch = !search || p.name.toLowerCase().includes(s) || p.sku?.toLowerCase().includes(s) || p.supplier?.toLowerCase().includes(s);
    const matchCat = filterCat === 'All' || p.category === filterCat;
    const matchStatus = filterStatus === 'All' ||
      (filterStatus === 'Low' && isLowStock(p.quantity, p.minStock)) ||
      (filterStatus === 'Expired' && isExpired(p.expiryDate)) ||
      (filterStatus === 'Expiring' && isExpiringSoon(p.expiryDate, 90)) ||
      (filterStatus === 'Active' && p.active) ||
      (filterStatus === 'Inactive' && !p.active);
    return matchSearch && matchCat && matchStatus;
  }).sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    if (sortBy === 'qty') return a.quantity - b.quantity;
    if (sortBy === 'expiry') return new Date(a.expiryDate) - new Date(b.expiryDate);
    if (sortBy === 'price') return b.sellingPrice - a.sellingPrice;
    return 0;
  });

  const openAdd = () => { setForm(EMPTY); setEditing(null); setShowModal(true); };
  const openEdit = (p) => { setForm({ ...p }); setEditing(p.id); setShowModal(true); };

  const handleSave = async () => {
    if (!form.name || form.sellingPrice === '' || form.quantity === '') {
      notify('Fill in required fields: name, price, quantity', 'error'); return;
    }
    setSaving(true);
    try {
      const data = {
        ...form,
        buyingPrice: parseFloat(form.buyingPrice) || 0,
        sellingPrice: parseFloat(form.sellingPrice),
        quantity: parseInt(form.quantity),
        minStock: parseInt(form.minStock) || 10,
        unitsPerStrip: parseInt(form.unitsPerStrip) || 1,
        stripsPerBox: parseInt(form.stripsPerBox) || 1,
        updatedAt: new Date().toISOString(),
        synced: false,
      };
      if (editing) {
        try {
          if (isMongoId(editing)) {
            const updated = await updateProduct(editing, data);
            await db.products.put({ ...updated, synced: true });
          } else {
            await db.products.update(editing, data);
          }
        } catch (error) {
          if (!shouldUseLocalFallback(error)) throw error;
          await db.products.update(editing, data);
        }
        await db.auditLogs.add({ userId: user.id, userName: user.name, action: 'PRODUCT_EDIT', details: `Edited product: ${form.name}`, timestamp: new Date().toISOString() });
        notify('Product updated!', 'success');
      } else {
        try {
          const created = await createProduct(data);
          await db.products.put({ ...created, synced: true });
        } catch (error) {
          if (!shouldUseLocalFallback(error)) throw error;
          await db.products.add({ ...data, createdAt: new Date().toISOString() });
        }
        await db.auditLogs.add({ userId: user.id, userName: user.name, action: 'PRODUCT_ADD', details: `Added product: ${form.name}`, timestamp: new Date().toISOString() });
        notify('Product added!', 'success');
      }
      setShowModal(false);
      loadProducts();
    } catch (err) { notify('Error: ' + err.message, 'error'); }
    setSaving(false);
  };

  const handleDelete = async (id) => {
    const p = products.find(x => x.id === id);
    try {
      if (isMongoId(id)) {
        await deleteProduct(id);
        await db.products.update(id, { active: false, synced: true, updatedAt: new Date().toISOString() });
      } else {
        await db.products.delete(id);
      }
      await db.auditLogs.add({ userId: user.id, userName: user.name, action: 'PRODUCT_DELETE', details: `Deleted product: ${p?.name}`, timestamp: new Date().toISOString() });
      notify('Product deleted', 'info');
      setDeleteId(null);
      loadProducts();
    } catch (error) {
      notify('Error: ' + (error?.response?.data?.error || error.message), 'error');
    }
  };

  const totalValue = products.reduce((s, p) => s + (p.quantity * p.buyingPrice), 0);
  const lowCount = products.filter(p => isLowStock(p.quantity, p.minStock)).length;
  const expiredCount = products.filter(p => isExpired(p.expiryDate)).length;

  const cats = ['All', ...new Set(products.map(p => p.category))].filter(Boolean);

  return (
    <div style={{ padding: '24px' }} className="fade-in">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800' }}>Stock & Products</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
            {products.length} products · Stock value: <strong style={{ color: 'var(--accent-green)' }}>{formatKsh(totalValue)}</strong>
          </p>
        </div>
        <button className="btn-primary" onClick={openAdd}><Plus size={16} /> Add Product</button>
      </div>

      {/* Summary pills */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {[
          { label: `${products.filter(p => p.active).length} Active`, color: '#00d68f', filter: 'Active' },
          { label: `${lowCount} Low Stock`, color: '#f59e0b', filter: 'Low' },
          { label: `${expiredCount} Expired`, color: '#ef4444', filter: 'Expired' },
          { label: `${products.filter(p => isExpiringSoon(p.expiryDate, 90)).length} Expiring Soon`, color: '#3b82f6', filter: 'Expiring' },
        ].map(s => (
          <button
            key={s.filter}
            onClick={() => setFilterStatus(filterStatus === s.filter ? 'All' : s.filter)}
            style={{
              padding: '6px 14px', borderRadius: '20px', border: `1px solid ${s.color}40`,
              background: filterStatus === s.filter ? `${s.color}20` : 'var(--bg-card)',
              color: s.color, fontSize: '12px', fontWeight: '700', cursor: 'pointer',
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
          <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input className="input-field" style={{ paddingLeft: '36px' }} placeholder="Search products..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select className="input-field" style={{ width: 'auto', minWidth: '140px' }} value={filterCat} onChange={e => setFilterCat(e.target.value)}>
          {cats.map(c => <option key={c}>{c}</option>)}
        </select>
        <select className="input-field" style={{ width: 'auto', minWidth: '140px' }} value={sortBy} onChange={e => setSortBy(e.target.value)}>
          <option value="name">Sort: Name</option>
          <option value="qty">Sort: Quantity</option>
          <option value="expiry">Sort: Expiry</option>
          <option value="price">Sort: Price</option>
        </select>
      </div>

      {/* Table */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg-secondary)' }}>
                {['Product', 'Category', 'Stock', 'Buying', 'Selling', 'Expiry', 'Batch', 'Status', ''].map(h => (
                  <th key={h} style={{ padding: '12px 16px', textAlign: 'left', fontSize: '12px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9} style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <Package size={40} style={{ opacity: 0.2, marginBottom: '12px', display: 'block', margin: '0 auto 12px' }} />
                  No products found
                </td></tr>
              ) : (
                filtered.map(p => {
                  const low = isLowStock(p.quantity, p.minStock);
                  const expired = isExpired(p.expiryDate);
                  const expiring = isExpiringSoon(p.expiryDate, 90);
                  const catColor = getCategoryColor(p.category);
                  return (
                    <tr key={p.id} className="table-row">
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: `${catColor}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: '14px' }}>💊</div>
                          <div>
                            <div style={{ fontSize: '13px', fontWeight: '700' }}>{p.name}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{p.sku || '-'} · {p.unitType}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ background: `${catColor}20`, color: catColor, padding: '3px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '600' }}>{p.category}</span>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ fontSize: '14px', fontWeight: '800', color: low ? '#f59e0b' : 'var(--text-primary)' }}>
                          {p.quantity}
                        </span>
                        {low && <div style={{ fontSize: '10px', color: '#f59e0b', fontWeight: '700' }}>⚠ LOW</div>}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '13px', color: 'var(--text-secondary)' }}>{formatKsh(p.buyingPrice)}</td>
                      <td style={{ padding: '12px 16px', fontSize: '13px', fontWeight: '700', color: 'var(--accent-green)' }}>{formatKsh(p.sellingPrice)}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{ fontSize: '12px', color: expired ? '#ef4444' : expiring ? '#f59e0b' : 'var(--text-secondary)', fontWeight: (expired || expiring) ? '700' : '400' }}>
                          {formatDate(p.expiryDate)}
                          {expired && ' ⛔'} {expiring && !expired && ` (${daysUntilExpiry(p.expiryDate)}d)`}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--text-muted)' }}>{p.batchNumber || '-'}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span className={`badge ${p.active ? 'badge-green' : 'badge-red'}`}>{p.active ? 'Active' : 'Inactive'}</span>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button onClick={() => openEdit(p)} style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.3)', borderRadius: '8px', padding: '6px', cursor: 'pointer', color: '#3b82f6', display: 'flex' }}>
                            <Edit3 size={13} />
                          </button>
                          <button onClick={() => setDeleteId(p.id)} style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', padding: '6px', cursor: 'pointer', color: '#ef4444', display: 'flex' }}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal" style={{ maxWidth: '600px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800' }}>{editing ? 'Edit Product' : 'Add New Product'}</h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={20} /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Product Name *</label>
                <input className="input-field" placeholder="e.g. Paracetamol 500mg" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Category</label>
                <select className="input-field" value={form.category} onChange={e => setForm(p => ({ ...p, category: e.target.value }))}>
                  <option value="">Select...</option>
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Unit Type</label>
                <select className="input-field" value={form.unitType} onChange={e => setForm(p => ({ ...p, unitType: e.target.value }))}>
                  {UNIT_TYPES.map(u => <option key={u}>{u}</option>)}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Units per Strip</label>
                <input className="input-field" type="number" min="1" placeholder="10" value={form.unitsPerStrip || ''} onChange={e => setForm(p => ({ ...p, unitsPerStrip: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Strips per Box</label>
                <input className="input-field" type="number" min="1" placeholder="10" value={form.stripsPerBox || ''} onChange={e => setForm(p => ({ ...p, stripsPerBox: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Buying Price (KSh) *</label>
                <input className="input-field" type="number" placeholder="0" value={form.buyingPrice} onChange={e => setForm(p => ({ ...p, buyingPrice: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Selling Price (KSh) *</label>
                <input className="input-field" type="number" placeholder="0" value={form.sellingPrice} onChange={e => setForm(p => ({ ...p, sellingPrice: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Quantity *</label>
                <input className="input-field" type="number" placeholder="0" value={form.quantity} onChange={e => setForm(p => ({ ...p, quantity: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Min Stock Alert</label>
                <input className="input-field" type="number" placeholder="10" value={form.minStock} onChange={e => setForm(p => ({ ...p, minStock: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>SKU / Code</label>
                <input className="input-field" placeholder="e.g. PCM001" value={form.sku} onChange={e => setForm(p => ({ ...p, sku: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Batch Number</label>
                <input className="input-field" placeholder="e.g. B2024001" value={form.batchNumber} onChange={e => setForm(p => ({ ...p, batchNumber: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Expiry Date</label>
                <input className="input-field" type="date" value={form.expiryDate} onChange={e => setForm(p => ({ ...p, expiryDate: e.target.value }))} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Supplier</label>
                <input className="input-field" placeholder="e.g. Cosmos Ltd" value={form.supplier} onChange={e => setForm(p => ({ ...p, supplier: e.target.value }))} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', gridColumn: '1/-1' }}>
                <input type="checkbox" id="active-toggle" checked={form.active} onChange={e => setForm(p => ({ ...p, active: e.target.checked }))} style={{ width: '18px', height: '18px', cursor: 'pointer' }} />
                <label htmlFor="active-toggle" style={{ fontSize: '14px', fontWeight: '600', cursor: 'pointer' }}>Product is active and available for sale</label>
              </div>

              {form.buyingPrice && form.sellingPrice && (
                <div style={{ gridColumn: '1/-1', background: 'rgba(0,214,143,0.1)', border: '1px solid rgba(0,214,143,0.2)', borderRadius: '10px', padding: '12px', display: 'flex', gap: '24px' }}>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Profit per unit</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--accent-green)' }}>{formatKsh(form.sellingPrice - form.buyingPrice)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Margin</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--accent-green)' }}>
                      {form.sellingPrice > 0 ? (((form.sellingPrice - form.buyingPrice) / form.sellingPrice) * 100).toFixed(0) : 0}%
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Box conversion</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--accent-green)' }}>
                      1 box = {(parseInt(form.stripsPerBox) || 1) * (parseInt(form.unitsPerStrip) || 1)} units
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px', marginTop: '24px', justifyContent: 'flex-end' }}>
              <button className="btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving...' : <><Check size={15} /> {editing ? 'Update Product' : 'Add Product'}</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteId && (
        <div className="modal-backdrop" onClick={() => setDeleteId(null)}>
          <div className="modal" style={{ maxWidth: '360px', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
            <div style={{ fontSize: '40px', marginBottom: '16px' }}>🗑️</div>
            <h3 style={{ margin: '0 0 8px', fontSize: '18px' }}>Delete Product?</h3>
            <p style={{ margin: '0 0 24px', color: 'var(--text-secondary)', fontSize: '14px' }}>
              This cannot be undone. Sales history will remain intact.
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button className="btn-secondary" onClick={() => setDeleteId(null)}>Cancel</button>
              <button className="btn-danger" onClick={() => handleDelete(deleteId)}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
