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
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
  return { start, end };
}

export const formatKsh = (amount) =>
  `KSh ${Number(amount || 0).toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;

export async function buildDailyReport(db, dateString = getNairobiDateString()) {
  const { start, end } = getNairobiDateRange(dateString);
  const sales = await db.collection('sales').find({
    timestamp: { $gte: start.toISOString(), $lte: end.toISOString() },
  }).toArray();

  const saleIds = sales.map((sale) => sale._id);
  const receiptNumbers = sales.map((sale) => sale.receiptNumber).filter(Boolean);
  const saleItems = saleIds.length || receiptNumbers.length
    ? await db.collection('saleItems').find({
      $or: [
        { saleId: { $in: saleIds } },
        { receiptNumber: { $in: receiptNumbers } },
      ],
    }).toArray()
    : [];

  const totalSales = sales.reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0);
  const totalProfit = sales.reduce((sum, sale) => sum + Number(sale.profit || 0), 0);

  const cashierMap = new Map();
  for (const sale of sales) {
    const name = sale.cashierName || 'Unknown';
    cashierMap.set(name, (cashierMap.get(name) || 0) + Number(sale.totalAmount || 0));
  }

  const productMap = new Map();
  for (const item of saleItems) {
    const current = productMap.get(item.productName) || { name: item.productName, qty: 0, revenue: 0 };
    current.qty += Number(item.quantity || 0);
    current.revenue += Number(item.subtotal || 0);
    productMap.set(item.productName, current);
  }

  const topProducts = [...productMap.values()]
    .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
    .slice(0, 5);

  const products = await db.collection('products').find({ active: { $ne: false } }).toArray();
  const lowStock = products
    .filter((product) => Number(product.quantity || 0) <= Number(product.minStock || 10))
    .sort((a, b) => Number(a.quantity || 0) - Number(b.quantity || 0))
    .slice(0, 10);
  const stockValue = products.reduce(
    (sum, product) => sum + Number(product.quantity || 0) * Number(product.buyingPrice || 0),
    0
  );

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
    message: buildWhatsAppMessage({
      dateString,
      totalSales,
      totalProfit,
      transactions: sales.length,
      topProducts,
      lowStock,
      stockValue,
      cashierBreakdown,
    }),
  };
}

export function buildWhatsAppMessage(report) {
  const dateLabel = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${report.dateString}T12:00:00+03:00`));

  return `CHEMIST DAILY REPORT
Date: ${dateLabel}

Total Sales: ${formatKsh(report.totalSales)}
Profit: ${formatKsh(report.totalProfit)}
Transactions: ${report.transactions}

Top Products:
${report.topProducts.map((product, index) => `${index + 1}. ${product.name}`).join('\n') || 'No sales today'}

Low Stock Alerts:
${report.lowStock.map((product) => `- ${product.name}: ${product.quantity} ${product.unitType || 'unit'}(s) left`).join('\n') || 'All stock levels OK'}

Cashier Performance:
${report.cashierBreakdown.map((cashier) => `- ${cashier.name}: ${formatKsh(cashier.total)}`).join('\n') || 'No cashier sales today'}

Current Stock Value:
${formatKsh(report.stockValue)}

Generated automatically at 7:00 PM`;
}
