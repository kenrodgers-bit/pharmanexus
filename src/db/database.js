import Dexie from 'dexie';

export const db = new Dexie('ChemistPOS');

db.version(1).stores({
  users: '++id, username, role, email, active, createdAt',
  products: '++id, name, category, sku, buyingPrice, sellingPrice, quantity, unitType, expiryDate, batchNumber, supplier, minStock, active',
  sales: '++id, cashierId, cashierName, totalAmount, profit, paymentMethod, timestamp, synced',
  saleItems: '++id, saleId, productId, productName, quantity, unitPrice, subtotal',
  stockMovements: '++id, productId, type, quantity, reason, userId, timestamp',
  auditLogs: '++id, userId, userName, action, details, timestamp',
  sessions: '++id, userId, token, createdAt, expiresAt',
  settings: 'key, value',
  whatsappReports: '++id, sentAt, status, reportData',
  receipts: '++id, saleId, data, timestamp',
});

db.version(2).stores({
  users: '++id, username, role, email, active, createdAt, lastLogin',
  products: '++id, name, category, sku, buyingPrice, sellingPrice, quantity, unitType, expiryDate, batchNumber, supplier, minStock, active, updatedAt',
  sales: '++id, cashierId, cashierName, totalAmount, profit, paymentMethod, timestamp, synced',
  saleItems: '++id, saleId, productId, productName, quantity, unitPrice, subtotal',
  stockMovements: '++id, productId, type, quantity, reason, userId, timestamp, synced',
  auditLogs: '++id, userId, userName, action, details, timestamp, synced',
  sessions: '++id, userId, token, createdAt, expiresAt',
  settings: 'key, value',
  whatsappReports: '++id, sentAt, status, to, reportDate, reportData',
  receipts: '++id, saleId, data, timestamp',
  syncQueue: '++id, entity, entityId, action, createdAt, attempts, status',
});

const DEFAULT_SETTINGS = [
  { key: 'chemist_name', value: '' },
  { key: 'chemist_address', value: '' },
  { key: 'chemist_phone', value: '' },
  { key: 'chemist_email', value: '' },
  { key: 'currency', value: 'KSh' },
  { key: 'whatsapp_enabled', value: false },
  { key: 'whatsapp_number', value: '' },
  { key: 'whatsapp_verified', value: false },
  { key: 'whatsapp_provider', value: 'manual' },
  { key: 'low_stock_threshold', value: 10 },
  { key: 'dark_mode', value: true },
  { key: 'receipt_footer', value: 'Thank you for shopping with us.' },
  { key: 'last_report_sent', value: null },
  { key: 'report_schedule', value: '19:00' },
  { key: 'timezone', value: 'Africa/Nairobi' },
  { key: 'api_base_url', value: import.meta.env.VITE_API_BASE_URL || '' },
];

const SAMPLE_PRODUCTS = [
  { name: 'Paracetamol 500mg', category: 'Analgesics', sku: 'PCM001', buyingPrice: 5, sellingPrice: 10, quantity: 500, unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2027-12-31', batchNumber: 'B2026001', supplier: 'Cosmos Ltd', minStock: 100, active: true },
  { name: 'Amoxicillin 250mg Capsule', category: 'Antibiotics', sku: 'AMX001', buyingPrice: 15, sellingPrice: 25, quantity: 200, unitType: 'capsule', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2027-09-30', batchNumber: 'B2026002', supplier: 'Universal Corp', minStock: 50, active: true },
  { name: 'Cetirizine 10mg', category: 'Antihistamines', sku: 'CTZ001', buyingPrice: 8, sellingPrice: 15, quantity: 80, unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2027-11-30', batchNumber: 'B2026003', supplier: 'Medisel', minStock: 50, active: true },
  { name: 'Piriton Syrup 100ml', category: 'Antihistamines', sku: 'PRT001', buyingPrice: 95, sellingPrice: 150, quantity: 12, unitType: 'bottle', unitsPerStrip: 1, stripsPerBox: 1, expiryDate: '2027-08-31', batchNumber: 'B2026004', supplier: 'GSK', minStock: 5, active: true },
  { name: 'Ibuprofen 400mg', category: 'Analgesics', sku: 'IBP001', buyingPrice: 10, sellingPrice: 20, quantity: 300, unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2028-03-31', batchNumber: 'B2026005', supplier: 'Cosmos Ltd', minStock: 100, active: true },
  { name: 'ORS Sachet', category: 'Rehydration', sku: 'ORS001', buyingPrice: 15, sellingPrice: 30, quantity: 150, unitType: 'sachet', unitsPerStrip: 1, stripsPerBox: 20, expiryDate: '2028-06-30', batchNumber: 'B2026006', supplier: 'Medisel', minStock: 30, active: true },
  { name: 'Omeprazole 20mg', category: 'Gastro', sku: 'OMP001', buyingPrice: 20, sellingPrice: 40, quantity: 120, unitType: 'capsule', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2027-10-31', batchNumber: 'B2026007', supplier: 'Universal Corp', minStock: 30, active: true },
  { name: 'Metformin 500mg', category: 'Diabetes', sku: 'MTF001', buyingPrice: 12, sellingPrice: 25, quantity: 200, unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2028-01-31', batchNumber: 'B2026008', supplier: 'Cosmos Ltd', minStock: 50, active: true },
  { name: 'Atorvastatin 20mg', category: 'Cardiovascular', sku: 'ATV001', buyingPrice: 30, sellingPrice: 55, quantity: 80, unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 3, expiryDate: '2027-12-31', batchNumber: 'B2026009', supplier: 'Ranbaxy', minStock: 30, active: true },
  { name: 'Cotrimoxazole 960mg', category: 'Antibiotics', sku: 'CTX001', buyingPrice: 8, sellingPrice: 15, quantity: 250, unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2027-11-30', batchNumber: 'B2026010', supplier: 'Universal Corp', minStock: 50, active: true },
  { name: 'Diclofenac 50mg', category: 'NSAIDs', sku: 'DCF001', buyingPrice: 8, sellingPrice: 15, quantity: 180, unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2028-02-28', batchNumber: 'B2026011', supplier: 'Cosmos Ltd', minStock: 50, active: true },
  { name: 'Albendazole 400mg', category: 'Anthelmintics', sku: 'ABZ001', buyingPrice: 25, sellingPrice: 50, quantity: 90, unitType: 'tablet', unitsPerStrip: 1, stripsPerBox: 20, expiryDate: '2028-04-30', batchNumber: 'B2026012', supplier: 'Medisel', minStock: 20, active: true },
  { name: 'Multivitamin Syrup 200ml', category: 'Vitamins', sku: 'MVT001', buyingPrice: 180, sellingPrice: 280, quantity: 35, unitType: 'bottle', unitsPerStrip: 1, stripsPerBox: 1, expiryDate: '2027-07-31', batchNumber: 'B2026013', supplier: 'Pharmaken', minStock: 10, active: true },
  { name: 'Azithromycin 500mg', category: 'Antibiotics', sku: 'AZT001', buyingPrice: 55, sellingPrice: 100, quantity: 60, unitType: 'tablet', unitsPerStrip: 3, stripsPerBox: 10, expiryDate: '2027-09-30', batchNumber: 'B2026014', supplier: 'Universal Corp', minStock: 20, active: true },
  { name: 'Fluconazole 150mg', category: 'Antifungals', sku: 'FLC001', buyingPrice: 45, sellingPrice: 80, quantity: 40, unitType: 'capsule', unitsPerStrip: 1, stripsPerBox: 20, expiryDate: '2028-05-31', batchNumber: 'B2026015', supplier: 'Ranbaxy', minStock: 15, active: true },
  { name: 'Insulin Regular 10ml', category: 'Diabetes', sku: 'INS001', buyingPrice: 650, sellingPrice: 950, quantity: 15, unitType: 'vial', unitsPerStrip: 1, stripsPerBox: 1, expiryDate: '2027-10-31', batchNumber: 'B2026016', supplier: 'Novo Nordisk', minStock: 5, active: true },
  { name: 'Dextrose 5% IV 500ml', category: 'IV Fluids', sku: 'DXT001', buyingPrice: 120, sellingPrice: 200, quantity: 25, unitType: 'bottle', unitsPerStrip: 1, stripsPerBox: 1, expiryDate: '2027-12-31', batchNumber: 'B2026017', supplier: 'Cosmos Ltd', minStock: 10, active: true },
  { name: 'Hydrocortisone Cream 15g', category: 'Dermatology', sku: 'HDC001', buyingPrice: 55, sellingPrice: 95, quantity: 28, unitType: 'tube', unitsPerStrip: 1, stripsPerBox: 1, expiryDate: '2028-01-31', batchNumber: 'B2026018', supplier: 'Medisel', minStock: 10, active: true },
  { name: 'Loperamide 2mg', category: 'Gastro', sku: 'LPM001', buyingPrice: 10, sellingPrice: 20, quantity: 100, unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2028-03-31', batchNumber: 'B2026019', supplier: 'Pharmaken', minStock: 30, active: true },
  { name: 'Vitamin C 500mg', category: 'Vitamins', sku: 'VTC001', buyingPrice: 5, sellingPrice: 12, quantity: 400, unitType: 'tablet', unitsPerStrip: 10, stripsPerBox: 10, expiryDate: '2028-06-30', batchNumber: 'B2026020', supplier: 'Cosmos Ltd', minStock: 80, active: true },
];

export async function ensureDefaultSettings(overrides = {}) {
  for (const setting of DEFAULT_SETTINGS) {
    const existing = await db.settings.get(setting.key);
    if (!existing) {
      await db.settings.put({
        ...setting,
        value: Object.hasOwn(overrides, setting.key) ? overrides[setting.key] : setting.value,
      });
    }
  }
}

export async function seedSampleProducts() {
  const productCount = await db.products.count();
  if (productCount > 0) return;

  const now = new Date().toISOString();
  await db.products.bulkAdd(
    SAMPLE_PRODUCTS.map((product) => ({
      ...product,
      createdAt: now,
      updatedAt: now,
      synced: false,
    }))
  );
}

export async function seedDatabase() {
  await ensureDefaultSettings();
  await seedSampleProducts();
}
