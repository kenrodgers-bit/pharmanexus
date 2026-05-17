# PharmaNexus

Production-oriented PWA for Kenyan chemists: fast POS, stock control, staff activity tracking, KSh reporting, offline support, and downloadable PDF/DOCX reports.

## What is included

- React + Vite PWA with installable Android/desktop manifest and service worker.
- Offline-first IndexedDB/Dexie local database for sales during unstable internet.
- First-run owner setup. No demo credentials are pre-filled or seeded.
- JWT authentication, refresh-token cookies, bcrypt password hashing, cached offline sessions, role-based navigation, and admin-only staff/stock/report pages.
- POS flow with product search, cart, cash/M-Pesa placeholder, receipt printing, stock reduction, and audit logs.
- Admin dashboard, stock/products, staff management, reports, alerts, audit logs, settings, and downloadable reports.
- Cashier dashboard, fast POS screen, and cashier-only sales history.
- Node/Express production API with MongoDB Atlas, Mongoose models, JWT auth, sales sync endpoint, analytics, and PDF/DOCX/CSV report exports.

## Folder structure

```text
src/                 React PWA frontend
src/db/              Dexie offline database
src/services/        Client sync helpers
server/              Express + MongoDB API and report export generators
public/              PWA manifest, icons, service worker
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
- `JWT_REFRESH_SECRET`
- `CORS_ORIGIN`

Client variable:

- `VITE_API_BASE_URL` optional. Leave empty for same-origin Render deployment. Set to `https://your-api-host/api` only when the frontend and backend are hosted separately.

## Deployment

Recommended Render deployment:

1. Push this repo to GitHub.
2. Create a Render Blueprint from `render.yaml`: https://dashboard.render.com/blueprint/new?repo=https://github.com/kenrodgers-bit/pharmanexus
3. Add production secrets from `.env.example`.
4. Build command: `npm ci && npm run build`.
5. Start command: `npm start`.

The Express server serves the built PWA from `dist` and exposes `/api/*`.

Required Render secret:

- `MONGODB_URI`

Render generates:

- `JWT_SECRET`
- `JWT_REFRESH_SECRET`

After Render deploys, open the live URL on Android Chrome. Tap the browser menu, then tap **Install app**. PharmaNexus installs with standalone display mode, maskable icons, service worker caching, and offline-first local sales storage.

## API modules

- `POST /api/auth/setup`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`
- `/api/users` admin staff management
- `/api/products`, `/api/categories`, `/api/suppliers`
- `/api/sales`, `/api/sales/sync`
- `/api/dashboard/overview`, `/api/dashboard/cashier`
- `/api/reports/daily`, `/api/reports/summary`
- `/api/reports/export?format=pdf|docx|csv`
- `/api/inventory`, `/api/notifications`

## Traditional reports

Admins can download sales reports as PDF, DOCX, or CSV directly from the Reports page. Reports include total sales, profit, transactions, average sale, cash/M-Pesa breakdown, top products, low stock, cashier breakdown, stock value, and recent transactions.

## Production notes

- Frontend secrets must not contain MongoDB credentials.
- Use strong `JWT_SECRET` and `JWT_REFRESH_SECRET` values in the platform secret manager.
- Cashiers can sell and view their own sales only in the UI.
- Admins manage staff, products, reports, audit logs, and business settings.
- Offline sales remain local and sync when the API is reachable again.
