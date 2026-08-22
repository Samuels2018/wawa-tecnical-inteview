# Web App — Setup Guide

This is the frontend of the project: a **React 19 single-page application** built with **Vite**, **TypeScript**, **React Router**, **TanStack Query**, and **Leaflet** (interactive maps). It lives at `apps/web` inside an npm-workspaces monorepo alongside the backend (`apps/api`) and communicates with it under the `/api` path prefix.

---

## 1. Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| **Node.js** | ≥ 22.x | The Docker build uses `node:22-alpine`; match it locally to avoid engine mismatches |
| **npm** | ≥ 10.x | Bundled with Node 22; used for workspace installs (`npm ci`) |
| **Git** | any recent | To clone the repository |
| **Backend API** | matching version | `apps/web` expects a reachable API (proxied under `/api`). See `apps/api` for how to start it |
| **Docker** (optional) | any recent | Only if you prefer running the production container instead of local dev |

> **Note:** No database or external services are required *by the web app itself*. Address search (geocoding) uses the public [Nominatim](https://nominatim.org) service out of the box.

---

## 2. Installing dependencies

Dependencies are managed from the **repository root** (a single `package-lock.json` covers both `apps/api` and `apps/web`).

```bash
# from the repository root
npm ci --include=dev
```

- `npm ci` performs a clean, reproducible install exactly matching the lockfile (same as the Docker build stage).
- `--include=dev` ensures dev tooling (TypeScript, Vite, Jest, `ts-jest`, type packages like `@types/react`, `@types/jest`, `@types/leaflet`, …) is installed — required to build and test.

If you are actively developing and don't mind a lockfile update:

```bash
npm install --include=dev
```

---

## 3. Environment variables

Vite only exposes variables to the browser if they are prefixed with **`VITE_`**. Define them in an `.env` file placed in `apps/web/` (e.g. `.env.local`, which should stay git-ignored).

| Variable | Required | Default | Description |
|---|---|---|---|
| `VITE_API_BASE_URL` | No | `/api` | Base URL used by the API client (`src/lib/api.ts`). In development, requests to `/api` are proxied by the Vite dev server; in production, `nginx.conf` forwards `/api` to the backend service. Override this **only** if your backend runs elsewhere (e.g. `http://localhost:3000`). |
| `VITE_NOMINATIM_BASE_URL` | No | `https://nominatim.openstreetmap.org` | Geocoding endpoint used by `src/lib/geocode.ts` (`searchPlaces()` / `parseNominatim()`) to resolve addresses in the route form. Point it at a self-hosted Nominatim instance if you need to avoid public-service rate limits. |

Key points:

- **Nothing is strictly required for local development** — both variables fall back to sane defaults (relative `/api` path + public Nominatim).
- **Never put secrets in `VITE_*` variables.** They are embedded into the client bundle and visible to anyone who opens DevTools.
- After changing any `VITE_*` variable, restart the dev server for changes to take effect.

Example `apps/web/.env.local`:

```dotenv
VITE_API_BASE_URL=http://localhost:3000/api
# VITE_NOMINATIM_BASE_URL=http://localhost:8080
```

---

## 4. Running the project locally

### 4.1 Development server (hot reload)

Start the backend first (see `apps/api` documentation), then:

```bash
npm run dev -w apps/web
```

Vite will print something like:

```
➜  Local:   http://localhost:5173/
➜  Network: use --host to expose
```

Open **http://localhost:5173**. API calls made by the app to `/api/*` are transparently proxied to the backend during development, so no CORS setup is needed.

### 4.2 Type-check & production build

The build script runs the TypeScript compiler first, so type errors fail the build:

```bash
npm run build -w apps/web
```

Output is written to `apps/web/dist/` (`index.html` + hashed assets under `dist/assets/`).

### 4.3 Preview the production build

Serve the built bundle locally to verify it behaves like the deployed site:

```bash
npm run preview -w apps/web
```

### 4.4 Tests

Unit tests (Jest + ts-jest) cover pure logic such as formatting and geocode parsing (`src/lib/*.spec.ts`):

```bash
npm test -w apps/web
```

### 4.5 Docker (production-like, optional)

Builds the static bundle and serves it behind nginx, which also proxies `/api` to your backend:

```bash
docker build -f apps/web/Dockerfile -t web .
docker run --rm -p 8080:80 \
  -e BACKEND_URL=http://host.docker.internal:3000 \  # adjust per apps/web/nginx.conf
  web
```

Then open **http://localhost:8080**.

---

## 5. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| `Failed to fetch` / empty lists | Backend isn't running or `VITE_API_BASE_URL` points to the wrong host. Start `apps/api` or set the variable explicitly. |
| CORS errors in console | You bypassed the dev-server proxy with a cross-origin `VITE_API_BASE_URL`. Prefer leaving the default `/api` so the proxy handles it. |
| Map tiles missing / broken layout | Leaflet's stylesheet must load; ensure `src/styles.css` imports remain intact and the page is served over HTTP(S), not opened via `file://`. |
| Geocode search returns nothing | Public Nominatim rate-limits aggressively. Wait, or self-host and set `VITE_NOMINATIM_BASE_URL`. |
| Engine/dependency errors on install | Confirm Node ≥ 22 (`node -v`); delete `node_modules` and re-run `npm ci --include=dev`. |
| Env var change ignored | Restart the Vite process — environment variables are read at server start, not per request. |