import mongoose from 'mongoose';
import dns from 'dns';

if (process.env.DNS_SERVERS !== 'system') {
  dns.setServers((process.env.DNS_SERVERS || '8.8.8.8,1.1.1.1').split(','));
}

const defaultDb = process.env.MONGODB_DB || 'pharmanexus';

export async function connectMongoose() {
  const connectionString = process.env.MONGODB_URI;
  if (!connectionString) {
    throw new Error('MONGODB_URI is required');
  }

  await mongoose.connect(connectionString, {
    dbName: process.env.MONGODB_DB || defaultDb,
    autoIndex: true,
    maxPoolSize: 10,
  });

  return mongoose.connection;
}

export async function disconnectMongoose() {
  await mongoose.disconnect();
}

export function getMongoose() {
  return mongoose;
}
