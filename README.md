# KemistPOS

Production-oriented PWA for Kenyan chemists: fast POS, stock control, staff activity tracking, KSh reporting, offline support, and WhatsApp owner reports.

## What is included

- React + Vite PWA with installable Android/desktop manifest and service worker.
- Offline-first IndexedDB/Dexie local database for sales during unstable internet.
- First-run owner setup. No demo credentials are pre-filled or seeded.
- Hashed local passwords, 12-hour sessions, role-based navigation, and admin-only staff/stock/report pages.
- POS flow with product search, cart, cash/M-Pesa placeholder, receipt printing, stock reduction, and audit logs.
- Admin dashboard, stock/products, staff management, reports, alerts, audit logs, settings, and WhatsApp reports.
- Node/Express production API with MongoDB, JWT auth, sales sync endpoint, daily report builder, and scheduled WhatsApp jobs.
- `SCHEMA.sql` for Supabase teams that prefer Supabase/RLS instead of MongoDB.

## Folder structure

```text
src/                 React PWA frontend
src/db/              Dexie offline database
src/services/        Client sync helpers
server/              Express + MongoDB API and WhatsApp cron
public/              PWA manifest, icons, service worker
SCHEMA.sql           Supabase schema/RLS reference
render.yaml          Render deployment blueprint
```

## Local setup

```bash
npm install
npm run build
npm run dev
```

On first launch, create the owner/admin account. The app then seeds sample medicines only, not demo users.

For the API server:

```bash
cp .env.example .env.local
npm run build
npm run server
```

The provided MongoDB URI belongs in `.env.local` or the deployment platform secret manager as `MONGODB_URI`. Do not commit it.

## Environment variables

Required server variables:

- `MONGODB_URI`
- `MONGODB_DB`
- `JWT_SECRET`
- `CORS_ORIGIN`

Optional WhatsApp variables:

- `ADMIN_WHATSAPP_NUMBER`
- `WHATSAPP_CLOUD_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_WHATSAPP_FROM`

## Deployment

Recommended Render deployment:

1. Push this repo to GitHub.
2. Create a Render Blueprint from `render.yaml`.
3. Add production secrets from `.env.example`.
4. Set `ENABLE_WHATSAPP_CRON=true`.
5. Build command: `npm ci && npm run build`.
6. Start command: `npm start`.

The Express server serves the built PWA from `dist` and exposes `/api/*`.

## WhatsApp reports

The server schedules reports Monday-Friday at `19:00` in `Africa/Nairobi`.

Reports include total sales, profit, transactions, top products, low stock, cashier breakdown, stock value, and timestamp. Duplicate scheduled sends are prevented by a unique MongoDB index on report date, recipient, and report kind.

Manual sending is available in the app through a WhatsApp deep link and in the API through `POST /api/whatsapp/send-now`.

## Production notes

- Frontend secrets must not contain MongoDB credentials.
- Use strong `JWT_SECRET` and provider credentials in the platform secret manager.
- Cashiers can sell and view their own sales only in the UI.
- Admins manage staff, products, reports, audit logs, WhatsApp settings, and business settings.
- Offline sales remain local and sync when `VITE_API_BASE_URL` is configured and the API is reachable.
