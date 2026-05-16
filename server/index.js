import 'dotenv/config';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import cron from 'node-cron';
import rateLimit from 'express-rate-limit';
import { ObjectId } from 'mongodb';
import { getDb } from './db.js';
import { buildDailyReport, getNairobiDateString } from './reporting.js';
import { sendWithRetry } from './whatsapp.js';

dotenv.config({ path: '.env.local' });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const port = Number(process.env.PORT || 8080);
const jwtSecret = process.env.JWT_SECRET || 'replace-this-secret-in-production';

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || true }));
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({ windowMs: 60 * 1000, limit: 240, standardHeaders: true, legacyHeaders: false }));

const requireAuth = (roles = []) => async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ error: 'Missing access token' });

    const payload = jwt.verify(token, jwtSecret);
    if (roles.length && !roles.includes(payload.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired access token' });
  }
};

const signToken = (user) =>
  jwt.sign(
    { sub: String(user._id), username: user.username, role: user.role, name: user.name },
    jwtSecret,
    { expiresIn: '12h' }
  );

app.get('/api/health', async (_req, res) => {
  const db = await getDb();
  await db.command({ ping: 1 });
  res.json({ ok: true, service: 'kemistpos-api', time: new Date().toISOString() });
});

app.post('/api/auth/setup', async (req, res) => {
  const db = await getDb();
  const userCount = await db.collection('users').countDocuments();
  if (userCount > 0) return res.status(409).json({ error: 'Owner setup has already been completed' });

  const { name, username, password, email = '', phone = '', chemistName = '' } = req.body || {};
  if (!name || !username || !password || password.length < 8) {
    return res.status(400).json({ error: 'Name, username, and 8+ character password are required' });
  }

  const now = new Date().toISOString();
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await db.collection('users').insertOne({
    name: name.trim(),
    username: username.toLowerCase().trim(),
    email: email.trim(),
    phone: phone.trim(),
    role: 'admin',
    active: true,
    passwordHash,
    createdAt: now,
    lastLogin: now,
  });

  await db.collection('settings').updateOne(
    { key: 'business' },
    { $set: { key: 'business', chemistName: chemistName.trim(), phone: phone.trim(), email: email.trim(), updatedAt: now } },
    { upsert: true }
  );

  const user = await db.collection('users').findOne({ _id: result.insertedId }, { projection: { passwordHash: 0 } });
  res.status(201).json({ user, token: signToken(user) });
});

app.post('/api/auth/login', async (req, res) => {
  const db = await getDb();
  const { username, password } = req.body || {};
  const user = await db.collection('users').findOne({ username: String(username || '').toLowerCase().trim() });
  if (!user || !user.active) return res.status(401).json({ error: 'Invalid username or password' });

  const ok = await bcrypt.compare(String(password || ''), user.passwordHash || '');
  if (!ok) return res.status(401).json({ error: 'Invalid username or password' });

  await db.collection('users').updateOne({ _id: user._id }, { $set: { lastLogin: new Date().toISOString() } });
  delete user.passwordHash;
  res.json({ user, token: signToken(user) });
});

app.post('/api/sales/sync', async (req, res) => {
  if (process.env.SYNC_API_TOKEN && req.headers['x-sync-token'] !== process.env.SYNC_API_TOKEN) {
    return res.status(401).json({ error: 'Invalid sync token' });
  }

  const db = await getDb();
  const { sale, items = [] } = req.body || {};
  if (!sale?.receiptNumber || !Array.isArray(items)) {
    return res.status(400).json({ error: 'Sale receiptNumber and items are required' });
  }

  const now = new Date().toISOString();
  const saleDocument = {
    ...sale,
    clientId: sale.id,
    syncedAt: now,
    updatedAt: now,
  };
  delete saleDocument.id;

  const result = await db.collection('sales').updateOne(
    { receiptNumber: sale.receiptNumber },
    { $setOnInsert: { createdAt: now }, $set: saleDocument },
    { upsert: true }
  );

  const storedSale = await db.collection('sales').findOne({ receiptNumber: sale.receiptNumber });
  await db.collection('saleItems').deleteMany({ receiptNumber: sale.receiptNumber });
  if (items.length) {
    await db.collection('saleItems').insertMany(items.map((item) => ({
      ...item,
      saleId: storedSale._id,
      receiptNumber: sale.receiptNumber,
      clientSaleId: sale.clientId || sale.id,
      syncedAt: now,
    })));
  }

  await db.collection('auditLogs').insertOne({
    userId: sale.cashierId,
    userName: sale.cashierName,
    action: result.upsertedCount ? 'SALE_SYNC_CREATE' : 'SALE_SYNC_UPDATE',
    details: `Synced receipt ${sale.receiptNumber}`,
    timestamp: now,
  });

  res.json({ ok: true, receiptNumber: sale.receiptNumber });
});

app.get('/api/reports/daily', requireAuth(['admin']), async (req, res) => {
  const db = await getDb();
  const report = await buildDailyReport(db, req.query.date || getNairobiDateString());
  res.json(report);
});

app.post('/api/whatsapp/send-now', requireAuth(['admin']), async (req, res) => {
  const db = await getDb();
  const to = req.body?.to || process.env.ADMIN_WHATSAPP_NUMBER;
  if (!to) return res.status(400).json({ error: 'WhatsApp recipient is required' });

  const report = await buildDailyReport(db, req.body?.date || getNairobiDateString());
  const sendResult = await sendWithRetry({ to, message: report.message });
  await db.collection('whatsappReports').insertOne({
    kind: 'manual',
    reportDate: report.date,
    to: sendResult.to,
    status: sendResult.status === 'skipped' ? 'skipped' : 'sent',
    provider: sendResult.provider,
    attempts: sendResult.attempts || 1,
    message: report.message,
    reportData: report,
    sentAt: new Date().toISOString(),
  });

  res.json({ ok: true, report, sendResult });
});

app.get('/api/products', requireAuth(), async (_req, res) => {
  const db = await getDb();
  const products = await db.collection('products').find({ active: { $ne: false } }).sort({ name: 1 }).toArray();
  res.json({ products });
});

app.post('/api/products', requireAuth(['admin']), async (req, res) => {
  const db = await getDb();
  const now = new Date().toISOString();
  const product = {
    ...req.body,
    buyingPrice: Number(req.body.buyingPrice || 0),
    sellingPrice: Number(req.body.sellingPrice || 0),
    quantity: Number(req.body.quantity || 0),
    minStock: Number(req.body.minStock || 10),
    active: req.body.active !== false,
    createdAt: now,
    updatedAt: now,
  };
  const result = await db.collection('products').insertOne(product);
  res.status(201).json({ product: { ...product, _id: result.insertedId } });
});

app.patch('/api/products/:id', requireAuth(['admin']), async (req, res) => {
  const db = await getDb();
  const _id = new ObjectId(req.params.id);
  const updates = { ...req.body, updatedAt: new Date().toISOString() };
  await db.collection('products').updateOne({ _id }, { $set: updates });
  res.json({ ok: true });
});

async function runScheduledWhatsAppReports() {
  const db = await getDb();
  const reportDate = getNairobiDateString();
  const to = process.env.ADMIN_WHATSAPP_NUMBER;
  if (!to) return;

  const existing = await db.collection('whatsappReports').findOne({
    kind: 'scheduled',
    reportDate,
    to,
    status: { $in: ['sent', 'sending'] },
  });
  if (existing) return;

  const reportLog = await db.collection('whatsappReports').insertOne({
    kind: 'scheduled',
    reportDate,
    to,
    status: 'sending',
    sentAt: new Date().toISOString(),
  });

  try {
    const report = await buildDailyReport(db, reportDate);
    const sendResult = await sendWithRetry({ to, message: report.message });
    await db.collection('whatsappReports').updateOne(
      { _id: reportLog.insertedId },
      {
        $set: {
          status: sendResult.status === 'skipped' ? 'skipped' : 'sent',
          provider: sendResult.provider,
          attempts: sendResult.attempts || 1,
          message: report.message,
          reportData: report,
          completedAt: new Date().toISOString(),
        },
      }
    );
  } catch (error) {
    await db.collection('whatsappReports').updateOne(
      { _id: reportLog.insertedId },
      {
        $set: {
          status: 'failed',
          error: error.message,
          completedAt: new Date().toISOString(),
        },
        $inc: { attempts: 1 },
      }
    );
  }
}

if (process.env.ENABLE_WHATSAPP_CRON !== 'false') {
  cron.schedule('0 19 * * 1-5', runScheduledWhatsAppReports, {
    timezone: 'Africa/Nairobi',
  });
}

const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) {
    next();
    return;
  }
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(port, () => {
  console.log(`KemistPOS server running on port ${port}`);
});
