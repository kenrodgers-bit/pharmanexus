import PDFDocument from 'pdfkit';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import Product from '../models/Product.js';
import Sale from '../models/Sale.js';
import SaleItem from '../models/SaleItem.js';
import { formatKsh } from './reporting.js';

const formatDateTime = (date) =>
  new Intl.DateTimeFormat('en-KE', {
    timeZone: 'Africa/Nairobi',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date));

const formatDate = (date) =>
  new Intl.DateTimeFormat('en-KE', {
    timeZone: 'Africa/Nairobi',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date));

const paymentLabel = (method = '') => {
  const value = String(method).toLowerCase();
  if (value === 'mpesa' || value === 'm-pesa') return 'M-Pesa';
  return 'Cash';
};

export async function buildExportReport({ from, to, period = 'custom' } = {}) {
  const end = to ? new Date(to) : new Date();
  const start = from ? new Date(from) : new Date(end);
  if (!from) start.setHours(0, 0, 0, 0);

  const sales = await Sale.find({ timestamp: { $gte: start, $lte: end } }).sort({ timestamp: -1, createdAt: -1 }).lean();
  const saleIds = sales.map((sale) => sale._id);
  const saleItems = saleIds.length ? await SaleItem.find({ saleId: { $in: saleIds } }).lean() : [];
  const products = await Product.find({ active: true }).lean();

  const totalSales = sales.reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0);
  const totalProfit = sales.reduce((sum, sale) => sum + Number(sale.profit || 0), 0);
  const cashSales = sales
    .filter((sale) => paymentLabel(sale.paymentMethod) === 'Cash')
    .reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0);
  const mpesaSales = sales
    .filter((sale) => paymentLabel(sale.paymentMethod) === 'M-Pesa')
    .reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0);

  const cashierMap = new Map();
  sales.forEach((sale) => {
    const name = sale.cashierName || 'Unknown';
    const current = cashierMap.get(name) || { name, total: 0, count: 0 };
    current.total += Number(sale.totalAmount || 0);
    current.count += 1;
    cashierMap.set(name, current);
  });

  const productMap = new Map();
  saleItems.forEach((item) => {
    const current = productMap.get(item.productName) || { name: item.productName, qty: 0, revenue: 0 };
    current.qty += Number(item.quantity || 0);
    current.revenue += Number(item.subtotal || 0);
    productMap.set(item.productName, current);
  });

  const lowStock = products
    .filter((product) => Number(product.quantity || 0) <= Number(product.minStock || 10))
    .sort((a, b) => Number(a.quantity || 0) - Number(b.quantity || 0))
    .slice(0, 15);

  const stockValue = products.reduce(
    (sum, product) => sum + Number(product.quantity || 0) * Number(product.buyingPrice || 0),
    0
  );

  return {
    title: 'PharmaNexus Sales Report',
    period,
    from: start,
    to: end,
    generatedAt: new Date(),
    summary: {
      totalSales,
      totalProfit,
      transactions: sales.length,
      averageSale: sales.length ? totalSales / sales.length : 0,
      cashSales,
      mpesaSales,
      margin: totalSales ? (totalProfit / totalSales) * 100 : 0,
      stockValue,
    },
    cashierBreakdown: [...cashierMap.values()].sort((a, b) => b.total - a.total),
    topProducts: [...productMap.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 10),
    lowStock,
    sales,
  };
}

const reportFilename = (report, extension) => {
  const from = report.from.toISOString().slice(0, 10);
  const to = report.to.toISOString().slice(0, 10);
  return `pharmanexus-report-${from}-to-${to}.${extension}`;
};

export function getReportFilename(report, format) {
  if (format === 'docx') return reportFilename(report, 'docx');
  if (format === 'csv') return reportFilename(report, 'csv');
  return reportFilename(report, 'pdf');
}

const pdfToBuffer = (doc) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });

export async function renderReportPdf(report) {
  const doc = new PDFDocument({ margin: 42, size: 'A4', info: { Title: report.title } });
  doc.font('Helvetica-Bold').fontSize(20).fillColor('#0f172a').text(report.title);
  doc.font('Helvetica').fontSize(10).fillColor('#475569').text(`Period: ${formatDate(report.from)} to ${formatDate(report.to)}`);
  doc.text(`Generated: ${formatDateTime(report.generatedAt)}`);
  doc.moveDown(1);

  const metrics = [
    ['Total Sales', formatKsh(report.summary.totalSales)],
    ['Total Profit', formatKsh(report.summary.totalProfit)],
    ['Transactions', String(report.summary.transactions)],
    ['Average Sale', formatKsh(report.summary.averageSale)],
    ['Cash Sales', formatKsh(report.summary.cashSales)],
    ['M-Pesa Sales', formatKsh(report.summary.mpesaSales)],
    ['Profit Margin', `${report.summary.margin.toFixed(1)}%`],
    ['Stock Value', formatKsh(report.summary.stockValue)],
  ];

  doc.font('Helvetica-Bold').fontSize(13).fillColor('#0f172a').text('Summary');
  metrics.forEach(([label, value], index) => {
    const x = 42 + (index % 2) * 250;
    const y = doc.y + (index % 2 === 0 ? 6 : -28);
    doc.roundedRect(x, y, 220, 24, 4).strokeColor('#cbd5e1').stroke();
    doc.font('Helvetica').fontSize(9).fillColor('#64748b').text(label, x + 8, y + 6, { width: 90 });
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text(value, x + 100, y + 6, { width: 105, align: 'right' });
    if (index % 2 === 1) doc.moveDown(1.2);
  });
  doc.moveDown(1.5);

  const drawList = (title, rows, mapper) => {
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#0f172a').text(title);
    if (!rows.length) {
      doc.font('Helvetica').fontSize(10).fillColor('#64748b').text('No data');
      doc.moveDown(0.8);
      return;
    }
    rows.forEach((row, index) => {
      doc.font('Helvetica').fontSize(10).fillColor('#0f172a').text(`${index + 1}. ${mapper(row)}`, { width: 500 });
    });
    doc.moveDown(0.8);
  };

  drawList('Top Products', report.topProducts.slice(0, 5), (item) => `${item.name} - ${item.qty} units - ${formatKsh(item.revenue)}`);
  drawList('Cashier Performance', report.cashierBreakdown, (item) => `${item.name} - ${formatKsh(item.total)} - ${item.count} sales`);
  drawList('Low Stock Alerts', report.lowStock.slice(0, 8), (item) => `${item.name} - ${item.quantity} ${item.unitType || 'unit'} left`);

  doc.font('Helvetica-Bold').fontSize(13).fillColor('#0f172a').text('Recent Transactions');
  doc.moveDown(0.3);
  doc.font('Helvetica-Bold').fontSize(9).text('Date', 42, doc.y, { width: 120 });
  doc.text('Cashier', 162, doc.y, { width: 130 });
  doc.text('Payment', 292, doc.y, { width: 70 });
  doc.text('Total', 362, doc.y, { width: 80, align: 'right' });
  doc.text('Receipt', 452, doc.y, { width: 90 });
  doc.moveDown(0.5);
  doc.moveTo(42, doc.y).lineTo(550, doc.y).strokeColor('#cbd5e1').stroke();
  doc.moveDown(0.3);

  report.sales.slice(0, 28).forEach((sale) => {
    if (doc.y > 760) doc.addPage();
    const y = doc.y;
    doc.font('Helvetica').fontSize(8).fillColor('#0f172a').text(formatDateTime(sale.timestamp || sale.createdAt), 42, y, { width: 120 });
    doc.text(sale.cashierName || '-', 162, y, { width: 130 });
    doc.text(paymentLabel(sale.paymentMethod), 292, y, { width: 70 });
    doc.text(formatKsh(sale.totalAmount), 362, y, { width: 80, align: 'right' });
    doc.text(sale.receiptNumber || '-', 452, y, { width: 90 });
    doc.moveDown(0.8);
  });

  return pdfToBuffer(doc);
}

const docText = (text, options = {}) => new TextRun({ text: String(text ?? ''), ...options });

const tableCell = (text, { bold = false, width = 20 } = {}) =>
  new TableCell({
    width: { size: width, type: WidthType.PERCENTAGE },
    margins: { top: 120, bottom: 120, left: 120, right: 120 },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
      bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
      left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
      right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
    },
    children: [new Paragraph({ children: [docText(text, { bold })] })],
  });

const simpleTable = (headers, rows) =>
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ children: headers.map((header) => tableCell(header, { bold: true, width: Math.floor(100 / headers.length) })) }),
      ...rows.map((row) =>
        new TableRow({ children: row.map((value) => tableCell(value, { width: Math.floor(100 / headers.length) })) })
      ),
    ],
  });

export async function renderReportDocx(report) {
  const document = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({ text: report.title, heading: HeadingLevel.TITLE }),
          new Paragraph({
            alignment: AlignmentType.LEFT,
            children: [
              docText(`Period: ${formatDate(report.from)} to ${formatDate(report.to)}`),
              docText(' | '),
              docText(`Generated: ${formatDateTime(report.generatedAt)}`),
            ],
          }),
          new Paragraph({ text: 'Summary', heading: HeadingLevel.HEADING_1 }),
          simpleTable(
            ['Metric', 'Value'],
            [
              ['Total Sales', formatKsh(report.summary.totalSales)],
              ['Total Profit', formatKsh(report.summary.totalProfit)],
              ['Transactions', report.summary.transactions],
              ['Average Sale', formatKsh(report.summary.averageSale)],
              ['Cash Sales', formatKsh(report.summary.cashSales)],
              ['M-Pesa Sales', formatKsh(report.summary.mpesaSales)],
              ['Profit Margin', `${report.summary.margin.toFixed(1)}%`],
              ['Current Stock Value', formatKsh(report.summary.stockValue)],
            ]
          ),
          new Paragraph({ text: 'Cashier Performance', heading: HeadingLevel.HEADING_1 }),
          simpleTable(
            ['Cashier', 'Sales', 'Transactions'],
            report.cashierBreakdown.map((cashier) => [cashier.name, formatKsh(cashier.total), cashier.count])
          ),
          new Paragraph({ text: 'Top Products', heading: HeadingLevel.HEADING_1 }),
          simpleTable(
            ['Product', 'Quantity', 'Revenue'],
            report.topProducts.map((product) => [product.name, product.qty, formatKsh(product.revenue)])
          ),
          new Paragraph({ text: 'Low Stock Alerts', heading: HeadingLevel.HEADING_1 }),
          simpleTable(
            ['Product', 'Quantity', 'Unit'],
            report.lowStock.map((product) => [product.name, product.quantity, product.unitType || 'unit'])
          ),
          new Paragraph({ text: 'Recent Transactions', heading: HeadingLevel.HEADING_1 }),
          simpleTable(
            ['Date', 'Cashier', 'Payment', 'Total', 'Receipt'],
            report.sales.slice(0, 60).map((sale) => [
              formatDateTime(sale.timestamp || sale.createdAt),
              sale.cashierName || '-',
              paymentLabel(sale.paymentMethod),
              formatKsh(sale.totalAmount),
              sale.receiptNumber || '-',
            ])
          ),
        ],
      },
    ],
  });

  return Packer.toBuffer(document);
}

export function renderReportCsv(report) {
  const rows = [
    ['Date', 'Cashier', 'Amount', 'Profit', 'Payment', 'Receipt'],
    ...report.sales.map((sale) => [
      formatDateTime(sale.timestamp || sale.createdAt),
      sale.cashierName || '',
      Number(sale.totalAmount || 0),
      Number(sale.profit || 0),
      paymentLabel(sale.paymentMethod),
      sale.receiptNumber || '',
    ]),
  ];

  return Buffer.from(rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n'));
}
