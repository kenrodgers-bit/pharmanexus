import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { db } from '../db/database.js';
import { getProducts } from '../api/products.js';
import { createSale } from '../api/sales.js';
import { formatKsh, generateReceiptNumber, getCategoryColor } from '../utils/helpers';
import { Search, Plus, Minus, Trash2, CreditCard, Smartphone, CheckCircle, X, ShoppingCart, Package } from 'lucide-react';

const shouldUseLocalFallback = (error) =>
  !navigator.onLine || !error?.response || error.response.status === 404 || error.response.status >= 500;

export default function POSPage() {
  const { user } = useAuth();
  const { notify } = useApp();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [amountPaid, setAmountPaid] = useState('');
  const [showReceipt, setShowReceipt] = useState(false);
  const [lastSale, setLastSale] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState('All');
  const searchRef = useRef(null);

  useEffect(() => {
    loadProducts();
    setTimeout(() => searchRef.current?.focus(), 300);
  }, []);

  const loadProducts = async () => {
    let all;
    try {
      all = await getProducts();
    } catch {
      all = await db.products.toArray();
    }
    setProducts(all.filter((p) => p.active && p.quantity > 0));
  };

  const categories = ['All', ...new Set(products.map(p => p.category))].filter(Boolean);

  const filtered = products.filter(p => {
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku?.toLowerCase().includes(search.toLowerCase()) ||
      p.category?.toLowerCase().includes(search.toLowerCase());
    const matchCat = activeCategory === 'All' || p.category === activeCategory;
    return matchSearch && matchCat;
  });

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(i => i.productId === product.id);
      if (existing) {
        if (existing.qty >= product.quantity) {
          notify(`Only ${product.quantity} ${product.unitType}(s) available`, 'warning');
          return prev;
        }
        return prev.map(i => i.productId === product.id ? { ...i, qty: i.qty + 1 } : i);
      }
      return [...prev, {
        productId: product.id, name: product.name, price: product.sellingPrice,
        buyingPrice: product.buyingPrice, qty: 1, maxQty: product.quantity,
        unitType: product.unitType,
      }];
    });
    if (window.navigator.vibrate) window.navigator.vibrate(30);
  };

  const updateQty = (productId, delta) => {
    setCart(prev => prev.map(i => {
      if (i.productId !== productId) return i;
      const newQty = i.qty + delta;
      if (newQty <= 0) return null;
      if (newQty > i.maxQty) { notify(`Max ${i.maxQty} available`, 'warning'); return i; }
      return { ...i, qty: newQty };
    }).filter(Boolean));
  };

  const removeFromCart = (productId) => setCart(prev => prev.filter(i => i.productId !== productId));

  const cartTotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const cartProfit = cart.reduce((s, i) => s + (i.price - i.buyingPrice) * i.qty, 0);
  const cartCount = cart.reduce((s, i) => s + i.qty, 0);
  const change = paymentMethod === 'cash' ? (parseFloat(amountPaid) || 0) - cartTotal : 0;

  const checkout = async () => {
    if (cart.length === 0) {
      notify('Add items to cart first', 'warning');
      return;
    }
    if (paymentMethod === 'cash' && parseFloat(amountPaid) < cartTotal) {
      notify('Amount paid is less than total', 'error');
      return;
    }

    setLoading(true);
    try {
      const receiptNo = generateReceiptNumber();
      const salePayload = {
        receiptNumber: receiptNo,
        items: cart.map((item) => ({
          productId: item.productId,
          productName: item.name,
          unitPrice: item.price,
          quantity: item.qty,
          subtotal: item.price * item.qty,
          unitType: item.unitType,
          batchNumber: item.batchNumber || '',
        })),
        totalAmount: cartTotal,
        profit: cartProfit,
        paymentMethod,
      };

      let sale;
      try {
        sale = await createSale(salePayload);
      } catch (error) {
        if (!shouldUseLocalFallback(error)) throw error;
        const timestamp = new Date().toISOString();
        const saleId = await db.transaction('rw', db.sales, db.saleItems, db.products, db.auditLogs, async () => {
          const id = await db.sales.add({
            receiptNumber: receiptNo,
            cashierId: user.id,
            cashierName: user.name,
            paymentMethod,
            totalAmount: cartTotal,
            profit: cartProfit,
            timestamp,
            synced: false,
            clientId: crypto.randomUUID?.() || receiptNo,
            status: 'completed',
          });

          await db.saleItems.bulkAdd(
            cart.map((item) => ({
              saleId: id,
              productId: item.productId,
              productName: item.name,
              quantity: item.qty,
              unitPrice: item.price,
              subtotal: item.price * item.qty,
            }))
          );

          await Promise.all(
            cart.map(async (item) => {
              const localProduct = await db.products.get(item.productId);
              if (localProduct) {
                await db.products.update(item.productId, {
                  quantity: Math.max(0, Number(localProduct.quantity || 0) - item.qty),
                  updatedAt: timestamp,
                });
              }
            })
          );

          await db.auditLogs.add({
            userId: user.id,
            userName: user.name,
            action: 'SALE_CREATE_OFFLINE',
            details: `Created offline sale ${receiptNo}`,
            timestamp,
            synced: false,
          });
          return id;
        });

        sale = { id: saleId, receiptNumber: receiptNo, createdAt: timestamp, synced: false };
        notify('Sale saved offline. It will sync when internet returns.', 'info');
      }

      setLastSale({
        saleId: sale.id,
        receiptNo: sale.receiptNumber,
        items: cart,
        total: cartTotal,
        profit: cartProfit,
        paymentMethod,
        amountPaid: paymentMethod === 'cash' ? parseFloat(amountPaid) : cartTotal,
        change,
        cashierName: user.name,
        timestamp: sale.createdAt || new Date(),
      });
      setShowReceipt(true);
      setCart([]);
      setAmountPaid('');
      await loadProducts();
      notify(`Sale complete! ${formatKsh(cartTotal)}`, 'success');
    } catch (err) {
      notify('Error processing sale: ' + (err?.response?.data?.error || err.message || 'Unknown error'), 'error');
    }
    setLoading(false);
  };

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - 64px)', overflow: 'hidden' }}>
      {/* Products panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px', gap: '12px' }}>
        {/* Search */}
        <div style={{ position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            ref={searchRef}
            className="input-field"
            style={{ paddingLeft: '40px', fontSize: '15px' }}
            placeholder="Search by name, SKU, or category... (fast!)"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {/* Categories */}
        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', flexShrink: 0, paddingBottom: '4px' }}>
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              style={{
                padding: '6px 14px', borderRadius: '20px', cursor: 'pointer',
                background: activeCategory === cat ? 'var(--accent-green)' : 'var(--bg-card)',
                color: activeCategory === cat ? '#000' : 'var(--text-secondary)',
                fontSize: '12px', fontWeight: '700', whiteSpace: 'nowrap',
                flexShrink: 0, transition: 'all 0.2s',
                border: '1px solid',
                borderColor: activeCategory === cat ? 'transparent' : 'var(--border)',
              }}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Product grid */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '10px', alignContent: 'start' }}>
          {filtered.length === 0 ? (
            <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
              <Package size={40} style={{ marginBottom: '12px', opacity: 0.3 }} />
              <p style={{ margin: 0 }}>No products found</p>
            </div>
          ) : (
            filtered.map(p => {
              const inCart = cart.find(i => i.productId === p.id);
              const catColor = getCategoryColor(p.category);
              return (
                <div
                  key={p.id}
                  className="pos-item"
                  onClick={() => addToCart(p)}
                  style={{ position: 'relative', borderColor: inCart ? 'var(--accent-green)' : 'var(--border)', background: inCart ? 'rgba(0,214,143,0.05)' : 'var(--bg-card)' }}
                >
                  {inCart && (
                    <div style={{
                      position: 'absolute', top: '8px', right: '8px',
                      background: 'var(--accent-green)', color: '#000',
                      borderRadius: '8px', padding: '2px 7px', fontSize: '11px', fontWeight: '800',
                    }}>
                      {inCart.qty}
                    </div>
                  )}
                  <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: `${catColor}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '10px', fontSize: '16px' }}>
                    💊
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: '700', lineHeight: 1.3, marginBottom: '6px', color: 'var(--text-primary)' }}>
                    {p.name}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '14px', fontWeight: '800', color: 'var(--accent-green)' }}>{formatKsh(p.sellingPrice)}</span>
                  </div>
                  <div style={{ fontSize: '11px', color: p.quantity <= 10 ? '#f59e0b' : 'var(--text-muted)', marginTop: '4px', fontWeight: p.quantity <= 10 ? '700' : '400' }}>
                    {p.quantity} {p.unitType}(s) left
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Cart panel */}
      <div style={{
        width: '340px', flexShrink: 0,
        background: 'var(--bg-secondary)', borderLeft: '1px solid var(--border)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        {/* Cart header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ShoppingCart size={18} color="var(--accent-green)" />
            <span style={{ fontWeight: '800', fontSize: '16px' }}>Cart</span>
            {cartCount > 0 && (
              <span style={{
                background: 'var(--accent-green)', color: '#000',
                borderRadius: '10px', padding: '2px 8px', fontSize: '12px', fontWeight: '800',
              }}>{cartCount}</span>
            )}
            {cart.length > 0 && (
              <button
                onClick={() => setCart([])}
                style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: '12px', fontWeight: '600' }}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Cart items */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px' }}>
          {cart.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
              <ShoppingCart size={40} style={{ opacity: 0.2, marginBottom: '12px' }} />
              <p style={{ margin: 0, fontSize: '14px' }}>Cart is empty</p>
              <p style={{ margin: '4px 0 0', fontSize: '12px' }}>Tap products to add them</p>
            </div>
          ) : (
            cart.map(item => (
              <div key={item.productId} style={{
                background: 'var(--bg-card)', borderRadius: '12px', padding: '12px',
                marginBottom: '8px', border: '1px solid var(--border)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '600', lineHeight: 1.3 }}>{item.name}</span>
                  <button onClick={() => removeFromCart(item.productId)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', flexShrink: 0 }}>
                    <Trash2 size={13} />
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      onClick={() => updateQty(item.productId, -1)}
                      style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'var(--border)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-primary)' }}
                    >
                      <Minus size={12} />
                    </button>
                    <span style={{ fontSize: '15px', fontWeight: '800', minWidth: '24px', textAlign: 'center' }}>{item.qty}</span>
                    <button
                      onClick={() => updateQty(item.productId, 1)}
                      style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'var(--accent-green)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000' }}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '14px', fontWeight: '800', color: 'var(--accent-green)' }}>{formatKsh(item.price * item.qty)}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{formatKsh(item.price)} each</div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Checkout */}
        <div style={{ padding: '16px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
          {/* Totals */}
          <div style={{ background: 'var(--bg-card)', borderRadius: '14px', padding: '14px', marginBottom: '12px', border: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Subtotal</span>
              <span style={{ fontSize: '13px', fontWeight: '600' }}>{formatKsh(cartTotal)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
              <span style={{ fontSize: '15px', fontWeight: '700' }}>Total</span>
              <span style={{ fontSize: '18px', fontWeight: '800', color: 'var(--accent-green)' }}>{formatKsh(cartTotal)}</span>
            </div>
          </div>

          {/* Payment method */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
            {[
              { id: 'cash', icon: <CreditCard size={14} />, label: 'Cash' },
              { id: 'mpesa', icon: <Smartphone size={14} />, label: 'M-Pesa' },
            ].map(m => (
              <button
                key={m.id}
                onClick={() => setPaymentMethod(m.id)}
                style={{
                  flex: 1, padding: '10px', borderRadius: '10px', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                  background: paymentMethod === m.id ? 'rgba(0,214,143,0.15)' : 'var(--bg-card)',
                  border: `1px solid ${paymentMethod === m.id ? 'var(--accent-green)' : 'var(--border)'}`,
                  color: paymentMethod === m.id ? 'var(--accent-green)' : 'var(--text-secondary)',
                  fontSize: '13px', fontWeight: '700', transition: 'all 0.2s',
                }}
              >
                {m.icon} {m.label}
              </button>
            ))}
          </div>

          {paymentMethod === 'cash' && (
            <div style={{ marginBottom: '10px' }}>
              <input
                className="input-field"
                type="number"
                placeholder="Amount received (KSh)"
                value={amountPaid}
                onChange={e => setAmountPaid(e.target.value)}
                style={{ marginBottom: '6px' }}
              />
              {parseFloat(amountPaid) > 0 && (
                <div style={{
                  display: 'flex', justifyContent: 'space-between',
                  padding: '8px 12px', borderRadius: '8px',
                  background: change >= 0 ? 'rgba(0,214,143,0.1)' : 'rgba(239,68,68,0.1)',
                  border: `1px solid ${change >= 0 ? 'rgba(0,214,143,0.3)' : 'rgba(239,68,68,0.3)'}`,
                }}>
                  <span style={{ fontSize: '13px', fontWeight: '600', color: change >= 0 ? 'var(--accent-green)' : '#ef4444' }}>
                    {change >= 0 ? 'Change' : 'Insufficient'}
                  </span>
                  <span style={{ fontSize: '14px', fontWeight: '800', color: change >= 0 ? 'var(--accent-green)' : '#ef4444' }}>
                    {formatKsh(Math.abs(change))}
                  </span>
                </div>
              )}
            </div>
          )}

          <button
            className="btn-primary"
            style={{ width: '100%', justifyContent: 'center', padding: '16px', fontSize: '16px' }}
            onClick={checkout}
            disabled={loading || cart.length === 0}
          >
            {loading ? (
              <><div style={{ width: '16px', height: '16px', border: '2px solid rgba(0,0,0,0.3)', borderTopColor: '#000', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} /> Processing...</>
            ) : (
              <><CheckCircle size={18} /> Complete Sale · {formatKsh(cartTotal)}</>
            )}
          </button>
        </div>
      </div>

      {/* Receipt Modal */}
      {showReceipt && lastSale && (
        <ReceiptModal sale={lastSale} onClose={() => setShowReceipt(false)} />
      )}
    </div>
  );
}

function ReceiptModal({ sale, onClose }) {
  const { settings } = useApp();
  const chemistName = settings?.chemist_name || 'Kamau Pharmacy & Chemist';
  const chemistAddress = settings?.chemist_address || 'Nairobi, Kenya';
  const chemistPhone = settings?.chemist_phone || '+254 712 345 678';

  const printReceipt = () => window.print();

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ maxWidth: '380px' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <CheckCircle size={22} color="var(--accent-green)" />
            <span style={{ fontSize: '16px', fontWeight: '700' }}>Sale Complete!</span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
            <X size={20} />
          </button>
        </div>

        <div className="receipt" style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid var(--border)' }}>
          <div style={{ textAlign: 'center', marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px dashed #ccc' }}>
            <div style={{ fontWeight: '800', fontSize: '14px' }}>{chemistName}</div>
            <div style={{ fontSize: '11px', color: '#666' }}>{chemistAddress}</div>
            <div style={{ fontSize: '11px', color: '#666' }}>Tel: {chemistPhone}</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '11px' }}>
            <span>Receipt #: {sale.receiptNo}</span>
            <span>{new Date(sale.timestamp).toLocaleDateString('en-KE')}</span>
          </div>
          <div style={{ fontSize: '11px', marginBottom: '8px' }}>Cashier: {sale.cashierName}</div>
          <div style={{ fontSize: '11px', marginBottom: '8px' }}>Time: {new Date(sale.timestamp).toLocaleTimeString('en-KE')}</div>

          <div style={{ borderTop: '1px dashed #ccc', paddingTop: '8px', marginBottom: '8px' }}>
            {sale.items.map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', fontSize: '12px' }}>
                <span style={{ flex: 1 }}>{item.name} x{item.qty}</span>
                <span style={{ fontWeight: '700' }}>{formatKsh(item.price * item.qty)}</span>
              </div>
            ))}
          </div>

          <div style={{ borderTop: '1px dashed #ccc', paddingTop: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '800', fontSize: '14px', marginBottom: '4px' }}>
              <span>TOTAL</span><span>{formatKsh(sale.total)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
              <span>Payment</span><span style={{ textTransform: 'uppercase' }}>{sale.paymentMethod}</span>
            </div>
            {sale.paymentMethod === 'cash' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                  <span>Received</span><span>{formatKsh(sale.amountPaid)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '700' }}>
                  <span>Change</span><span>{formatKsh(sale.change)}</span>
                </div>
              </>
            )}
          </div>

          <div style={{ textAlign: 'center', marginTop: '12px', paddingTop: '8px', borderTop: '1px dashed #ccc', fontSize: '11px', color: '#888' }}>
            {settings?.receipt_footer || 'Thank you! Come again.'}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', marginTop: '16px' }}>
          <button className="btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={printReceipt}>
            🖨️ Print
          </button>
          <button className="btn-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={onClose}>
            New Sale
          </button>
        </div>
      </div>
    </div>
  );
}
