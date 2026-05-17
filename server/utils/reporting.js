import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import SaleItem from '../models/SaleItem.js';

const TIMEZONE = 'Africa/Nairobi';

export function getNairobiDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getNairobiDateRange(dateString = getNairobiDateString()) {
  const start = new Date(`${dateString}T00:00:00+03:00`);
  const end = new Date(`${dateString}T23:59:59.999+03:00`);
  return { start, end };
}

export const formatKsh = (amount) => `KSh ${Number(amount || 0).toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;

export async function buildDailyReport(dateString = getNairobiDateString()) {
  const { start, end } = getNairobiDateRange(dateString);
  const sales = await Sale.find({ createdAt: { $gte: start, $lte: end } }).lean();
  const saleIds = sales.map((sale) => sale._id);
  const saleItems = saleIds.length ? await SaleItem.find({ saleId: { $in: saleIds } }).lean() : [];

  const totalSales = sales.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0);
  const totalProfit = sales.reduce((sum, item) => sum + Number(item.profit || 0), 0);
  const cashierMap = new Map();
  sales.forEach((sale) => {
    const name = sale.cashierName || 'Unknown';
    cashierMap.set(name, (cashierMap.get(name) || 0) + Number(sale.totalAmount || 0));
  });

  const productMap = new Map();
  saleItems.forEach((item) => {
    const current = productMap.get(item.productName) || { name: item.productName, qty: 0, revenue: 0 };
    current.qty += Number(item.quantity || 0);
    current.revenue += Number(item.subtotal || 0);
    productMap.set(item.productName, current);
  });

  const topProducts = [...productMap.values()]
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, 5);

  const products = await Product.find({ active: true }).lean();
  const lowStock = products
    .filter((product) => Number(product.quantity || 0) <= Number(product.minStock || 10))
    .sort((a, b) => Number(a.quantity || 0) - Number(b.quantity || 0))
    .slice(0, 10);
  const stockValue = products.reduce((sum, product) => sum + Number(product.quantity || 0) * Number(product.buyingPrice || 0), 0);

  const cashierBreakdown = [...cashierMap.entries()]
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total);

  return {
    date: dateString,
    generatedAt: new Date().toISOString(),
    totalSales,
    totalProfit,
    transactions: sales.length,
    topProducts,
    lowStock,
    stockValue,
    cashierBreakdown,
  };
}

export async function buildSummaryReport(range = '7d') {
  const now = new Date();
  const unit = range.endsWith('d') ? 'days' : range.endsWith('m') ? 'months' : 'days';
  const count = Number(range.replace(/[^0-9]/g, '')) || 7;
  const from = new Date(now);
  if (unit === 'months') {
    from.setMonth(now.getMonth() - count);
  } else {
    from.setDate(now.getDate() - count);
  }

  const sales = await Sale.find({ createdAt: { $gte: from } }).lean();
  const totalSales = sales.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0);
  const totalProfit = sales.reduce((sum, item) => sum + Number(item.profit || 0), 0);
  const transactions = sales.length;
  const cashierMap = new Map();
  sales.forEach((sale) => cashierMap.set(sale.cashierName || 'Unknown', (cashierMap.get(sale.cashierName || 'Unknown') || 0) + Number(sale.totalAmount || 0)));

  const items = await SaleItem.find({ saleId: { $in: sales.map((sale) => sale._id) } }).lean();
  const productMap = new Map();
  items.forEach((item) => {
    const current = productMap.get(item.productName) || { name: item.productName, qty: 0 };
    current.qty += Number(item.quantity || 0);
    productMap.set(item.productName, current);
  });

  return {
    range,
    totalSales,
    totalProfit,
    transactions,
    bestSelling: [...productMap.values()].sort((a, b) => b.qty - a.qty).slice(0, 5),
    cashierPerformance: [...cashierMap.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total),
  };
}
