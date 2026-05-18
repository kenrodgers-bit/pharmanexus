import api from '../api/client.js';
import { db } from '../db/database';

export async function syncPendingSales() {
  if (!navigator.onLine) return { synced: 0 };

  const pendingSales = await db.sales.where('synced').equals(false).toArray();
  let synced = 0;

  for (const sale of pendingSales) {
    const items = await db.saleItems.where('saleId').equals(sale.id).toArray();
    const response = await api.post('/sales/sync', { sale, items });
    await db.sales.update(sale.id, {
      synced: true,
      remoteId: response.data?.saleId,
    });
    synced += 1;
  }

  return { synced };
}
