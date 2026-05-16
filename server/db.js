import { MongoClient } from 'mongodb';
import dns from 'dns';

if (process.env.DNS_SERVERS !== 'system') {
  dns.setServers((process.env.DNS_SERVERS || '8.8.8.8,1.1.1.1').split(','));
}

let client;
let database;

export async function getDb() {
  if (database) return database;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is required');
  }

  client = new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
  });

  await client.connect();
  database = client.db(process.env.MONGODB_DB || 'kemistpos');
  await ensureIndexes(database);
  return database;
}

export async function closeDb() {
  if (client) await client.close();
  client = null;
  database = null;
}

async function ensureIndexes(db) {
  await Promise.all([
    db.collection('users').createIndex({ username: 1 }, { unique: true }),
    db.collection('users').createIndex({ role: 1, active: 1 }),
    db.collection('products').createIndex({ name: 'text', sku: 1, category: 1 }),
    db.collection('products').createIndex({ expiryDate: 1, quantity: 1 }),
    db.collection('sales').createIndex({ receiptNumber: 1 }, { unique: true, sparse: true }),
    db.collection('sales').createIndex({ cashierId: 1, timestamp: -1 }),
    db.collection('saleItems').createIndex({ saleId: 1 }),
    db.collection('auditLogs').createIndex({ timestamp: -1, userId: 1 }),
    db.collection('settings').createIndex({ key: 1 }, { unique: true }),
    db.collection('whatsappReports').createIndex({ reportDate: 1, status: 1 }),
    db.collection('whatsappReports').createIndex(
      { reportDate: 1, to: 1, kind: 1 },
      { unique: true, partialFilterExpression: { status: { $in: ['sent', 'sending'] } } }
    ),
  ]);
}
