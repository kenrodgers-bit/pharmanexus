import { db } from '../db/database';

const getApiBaseUrl = async () => {
  const setting = await db.settings.get('api_base_url');
  return setting?.value || import.meta.env.VITE_API_BASE_URL || '';
};

const postJson = async (url, payload) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(import.meta.env.VITE_SYNC_API_TOKEN ? { 'x-sync-token': import.meta.env.VITE_SYNC_API_TOKEN } : {}),
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`Sync failed with status ${response.status}`);
  }
  return response.json();
};

export async function syncPendingSales() {
  if (!navigator.onLine) return { synced: 0 };

  const apiBaseUrl = await getApiBaseUrl();
  if (!apiBaseUrl) return { synced: 0, skipped: 'missing-api-base-url' };

  const pendingSales = await db.sales.where('synced').equals(false).toArray();
  let synced = 0;

  for (const sale of pendingSales) {
    const items = await db.saleItems.where('saleId').equals(sale.id).toArray();
    await postJson(`${apiBaseUrl.replace(/\/$/, '')}/api/sales/sync`, { sale, items });
    await db.sales.update(sale.id, { synced: true });
    synced += 1;
  }

  return { synced };
}
