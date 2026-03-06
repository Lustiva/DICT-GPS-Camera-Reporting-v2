# DICT GPS Camera Reporting

Full-stack monorepo for authenticated GPS camera reporting with role-based admin and employee views.

## Stack

- Frontend: React (Vite) + TypeScript + Tailwind CSS
- Backend: Node.js + Express
- Database: MongoDB + Mongoose
- Storage: local disk uploads (`server/uploads`) served via Express static files

## Monorepo Structure

- `server` - Express API, auth, role protection, report uploads, seed script
- `frontend` - React web app (mobile-first employee camera + desktop admin dashboard)

## Features Delivered

- JWT authentication + bcrypt password hashing
- Roles: `ADMIN`, `EMPLOYEE`
- Admin can create/list employees
- Employee login required before camera/report usage
- GPS capture via `navigator.geolocation`
- Reverse geocoding via OpenStreetMap Nominatim (free API)
- Canvas-stamped image generation client-side
- Employee report upload (`multipart/form-data`) with server-enforced employee identity from JWT
- Admin report listing with filters:
  - event type
  - date range
  - employee search (name/employeeNo/email)
- Admin report detail includes:
  - full stamped image
  - employee profile fields
  - coordinates + timestamp
  - React Leaflet map centered to report coordinates
- Logout button with icon in employee/admin UI

## Setup

### 1) Backend

```bash
cd server
cp .env.example .env
npm install
```

Edit `server/.env` as needed:

- `MONGODB_URI` (default: `mongodb://127.0.0.1:27017/dict-gps-camera-reporting`)
- `JWT_SECRET` (replace with strong value)
- `FRONTEND_ORIGIN` (single allowed frontend origin)
- `FRONTEND_ORIGINS` (comma-separated allowed origins)
- `FRONTEND_ORIGIN_PATTERNS` (wildcard patterns, e.g. `https://*.ngrok-free.app`)
- `ALLOW_TUNNEL_ORIGINS=true` to allow common tunnel hosts in dev

Seed admin + sample employee:

```bash
node scripts/seedAdmin.js
```

Run backend:

```bash
npm run dev
```

API base URL: `http://localhost:4000`

### 2) Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Frontend URL: `http://localhost:5173`

Logo asset:

- The DICT logo is configured at `frontend/public/dict-logo.png`.
- It is displayed in login, employee, and admin headers.

## Sample Credentials

Seed defaults (from `server/.env.example`):

- Admin
  - Email: `admin@dict.local`
  - Password: `Admin123!`
  - Employee No: `ADM-001`
- Employee
  - Email: `employee@dict.local`
  - Password: `Employee123!`
  - Employee No: `EMP-001`

## Key Routes

### Frontend

- `/login`
- `/employee/camera`
- `/employee/my-reports`
- `/admin/dashboard`
- `/admin/reports/:id`
- `/admin/employees`

### Backend

Auth:

- `POST /auth/login`
- `GET /auth/me`

Employee:

- `POST /reports` (EMPLOYEE only, multipart: `image` + metadata)
- `GET /reports/mine` (EMPLOYEE only)

Admin:

- `POST /admin/employees`
- `GET /admin/employees`
- `GET /admin/reports`
- `GET /admin/reports/:id`

## Troubleshooting

### Camera permission issues

- In browser site settings, allow camera for the frontend origin (for local dev, `http://localhost:5173`).
- If rear camera is not available, app falls back from strict `facingMode: { exact: "environment" }` to `ideal`.
- On desktop with no camera, capture will fail until a camera device is available.

### Geolocation issues (HTTP vs HTTPS)

- `navigator.geolocation` works on:
  - `http://localhost` (local development)
  - HTTPS origins
- It does not work on non-localhost plain HTTP domains.
- If location is denied by the user/browser, reports cannot be captured because GPS is required.
- For physical phone testing, use HTTPS tunnel URLs for frontend/backend and set:
  - `frontend/.env` -> `VITE_API_BASE_URL=https://<your-backend-tunnel>`
  - `server/.env` -> include your frontend tunnel in `FRONTEND_ORIGINS` (or matching wildcard in `FRONTEND_ORIGIN_PATTERNS`)

### OpenStreetMap Nominatim limits

- Reverse geocoding uses free OSM Nominatim endpoint.
- If rate-limited or temporarily unavailable, app still keeps coordinates and uses coordinate fallback as address text.

## Scripts

Backend (`server`):

- `npm run dev` - start API with nodemon
- `npm start` - start API with node
- `npm run seed` - run `scripts/seedAdmin.js`

Frontend (`frontend`):

- `npm run dev` - start Vite dev server
- `npm run build` - type-check + production build
- `npm run preview` - preview production build
