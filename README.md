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
MONGODB_SCHEMA.md    MongoDB collections, indexes, and API security notes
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
- `CORS_ORIGIN` optional. Leave unset for same-origin Render deployment. Set it only if the frontend and API are hosted on different domains.

Client variable:

- `VITE_API_BASE_URL` optional. Leave empty for same-origin Render deployment. Set to `https://your-api-host/api` only when the frontend and backend are hosted separately.

## Deployment

Recommended long-term free deployment: **Koyeb Free + MongoDB Atlas Free**.

Koyeb is the preferred free host for this full-stack build because it can run the existing Express server and React PWA together from the included `Dockerfile`. Free services can still scale to zero after idle time, but this is the best no-cost fit without refactoring the backend into serverless functions.

Koyeb setup:

1. Push this repo to GitHub.
2. Create a Koyeb Web Service from the GitHub repo.
3. Choose **Dockerfile** build mode.
4. Select the free instance.
5. Set environment variables:
   - `MONGODB_URI`
   - `MONGODB_DB=pharmanexus`
   - `JWT_SECRET`
   - `JWT_REFRESH_SECRET`
6. Leave `VITE_API_BASE_URL` empty so the PWA uses same-origin `/api`.
7. Deploy, then open the Koyeb public URL on Android Chrome and tap **Install app**.

Backup free Render deployment:

1. Push this repo to GitHub.
2. Create a Render Blueprint from `render.yaml`: https://dashboard.render.com/blueprint/new?repo=https://github.com/kenrodgers-bit/pharmanexus
3. Confirm the service plan is `free`.
4. Add `MONGODB_URI` from MongoDB Atlas when Render asks for secrets.
5. Build command: `npm ci && npm run build`.
6. Start command: `npm start`.

The Express server serves the built PWA from `dist` and exposes `/api/*`. Vercel Hobby can host the static PWA, but this repository is currently a full Express + MongoDB API, so Render Free is the safer no-cost deployment target without a serverless refactor.

Free-host daily-use note:

- Free services can spin down after idle time. The first customer after a quiet period may wait while the service wakes.
- Offline POS mode still keeps sales locally on the device and syncs when the API is reachable.
- For a busy chemist that needs always-on zero-delay access, upgrade only the web service later; the app code does not need to change.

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
