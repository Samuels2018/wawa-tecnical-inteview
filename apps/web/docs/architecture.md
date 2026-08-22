# Architecture — Web App (`apps/web`)

## 1. Overall Architectural Style

A **single-page application (SPA)** built with **React 19 + TypeScript**, following a **layered, feature-oriented component architecture**:

- **Presentation layer** — route-level pages (`src/pages`) composed of reusable components (`src/components`).
- **State management** — split by concern:
  - **Server state** via TanStack Query (`src/queries/hooks.ts`) — caching, retries, invalidation.
  - **Local/UI state** — React `useState` inside forms/modals; no global client-state library.
- **Service/API layer** — a typed thin client over `fetch` (`src/lib/api.ts`), isolated behind query/mutation hooks so components never call HTTP directly.
- **Pure utility/domain helpers** — formatting and geocoding logic (`src/lib/format.ts`, `src/lib/geocode.ts`) kept side-effect-free and unit-testable.
- **Single-origin delivery** — nginx serves static assets and reverse-proxies `/api` to the backend, so the browser only ever talks to one origin (mirrored in dev by the Vite proxy).

There is no client-side persistence or routing-level data loaders; all remote data lives in the Query cache keyed by stable query keys.

## 2. Technology Stack

| Concern | Choice |
|---|---|
| UI framework | React 19 (StrictMode), JSX/TSX |
| Language | TypeScript (strict, `tsc --noEmit` gate in build) |
| Build tool | Vite (+ `@vitejs/plugin-react`) |
| Routing | react-router-dom v7 (`BrowserRouter`) |
| Server state | @tanstack/react-query v5 |
| Mapping | Leaflet 1.9 + react-leaflet v5 (OSM tiles) |
| Styling | Single global stylesheet (`src/styles.css`) |
| Testing | Jest + ts-jest + @types/jest |
| Runtime/deploy | Node 22 (build), nginx:alpine (serve + API proxy), Docker multi-stage |

## 3. Components and Responsibilities

### Entry & shell
| Component | Responsibility |
|---|---|
| `src/main.tsx` | Mounts `<App />` into `#root`; wraps it in `StrictMode` + `BrowserRouter`. |
| `src/App.tsx` | Creates the singleton `QueryClient` (staleTime 5s, retry 1), provides it app-wide, renders the global `ConflictsBanner` and the route table: `/` → RoutesListPage, `/routes/:id` → RouteDetailPage, `/conflicts` → ConflictsPage. |

### Pages (`src/pages`)
| Component | Responsibility |
|---|---|
| `RoutesListPage` | Lists routes (`useRoutes`), shows conflict summary (`useConflicts`); hosts create/delete route mutations and window descriptions. |
| `RouteDetailPage` | Route detail composition root: loads route (`useRoute`) and conflicts (`useConflictPairs`); renders `RouteMap`, `DutiesPanel`, `ConflictsBanner`; triggers updates via `useUpdateRoute`. |
| `ConflictsPage` | Dedicated conflict explorer using `useConflictPairs` + `formatWindow`. |

### Components (`src/components`)
| Component | Responsibility |
|---|---|
| `RouteMap` | Leaflet map rendering route points with numbered markers (`numberedIcon()`), auto-fitting bounds (`FitBounds`). |
| `DutiesPanel` | Lists a route's duties; delete via `useDeleteDuty`; renders conflict annotations (`Props` referencing `ConflictPair`). |
| `DutyForm` | Create duty assignments: picks units (`useUnits`), inline unit creation (`useCreateUnit`), submits `useCreateDuty`; local datetime handling via `format.ts` helpers and `inTwoHours()` default. |
| `RouteFormModal` | Create/edit routes with validation (`validate()`) and address autocomplete through the geocoder. |
| `ConflictsBanner` | Global awareness strip shown on every screen; reads overlapping-duty pairs (`useConflictPairs`) and formats windows (`formatWindow`). |

### Libraries (`src/lib`)
| Module | Responsibility |
|---|---|
| `api.ts` | Typed REST client under `/api`; uniform error handling raising `ApiError` (parses backend `message`, supports arrays and 204 responses). Namespaces: `routes`, `units`, `duties` (incl. `conflicts`). |
| `types.ts` | Domain contracts shared across layers: `RoutePoint`, `RouteListItem`, `RouteDetail`, `Unit`, `Duty`, `ConflictPair`. |
| `geocode.ts` | Nominatim search wrapper: `searchPlaces()` (user-triggered, AbortController timeout 8s) and defensive `parseNominatim()` mapping to `GeoPlace[]`. |
| `format.ts` | Pure datetime/window utilities: `DAY`, `TIME` formatters, `formatWindow()`, `<->` local-input conversions. Covered by `format.spec.ts` / `geocode.spec.ts`. |

### Data access (`src/queries/hooks.ts`)
Central query-key registry (`keys`: `routes`, `route(id)`, `units`, `conflicts`) plus:
- **Queries:** `useRoutes`, `useRoute`, `useUnits`, `useConflicts`, derived `useConflictPairs`.
- **Mutations:** `useCreateRoute`, `useUpdateRoute`, `useDeleteRoute`, `useCreateUnit`, `useDeleteUnit`, `useCreateDuty`, `useDeleteDuty` — each wired to a shared `useInvalidator()` that busts all collection/detail caches on success (simple, correctness-first cache coherence).

## 4. Data Flow

1. **Read path:** Page mounts → query hook checks the TanStack Query cache → on miss/stale, `api.ts` performs `fetch('/api/...')` → nginx (prod) or Vite proxy (dev) forwards to the backend → response typed via `lib/types.ts` → cached and rendered.
2. **Write path:** Form/modal → mutation hook → `api.ts` (POST/PATCH/DELETE) → on success `useInvalidator()` invalidates all keys → active queries refetch → UI (including the global conflicts banner) converges automatically.
3. **Geocoding flow (bypasses the query cache):** `RouteFormModal` → user-triggered `searchPlaces()` → direct HTTPS to Nominatim → `parseNominatim()` sanitizes results → chosen coordinates become `RoutePoint`s in the route payload sent to the backend.
4. **Errors:** Non-2xx responses are normalized into `ApiError` (status + human message) and surfaced by mutation consumers; queries retry once.

```mermaid
flowchart LR
    U[User] -->|interacts| PAGES["Pages<br/>RoutesList · RouteDetail · Conflicts"]
    PAGES --> H["Query/Mutation Hooks<br/>src/queries/hooks.ts"]
    H -->|cache hit| C[(TanStack Query Cache)]
    H -->|miss / invalidate| API["api.ts<br/>typed fetch client"]
    API -->|"/api/*"| NGINX["nginx<br/>static assets + /api proxy"]
    NGINX -->|proxy_pass /| BE["NestJS backend :3000"]
    RFM["RouteFormModal"] -->|user-triggered| NOM["Nominatim (OSM)<br/>geocoding API"]
    MAP["RouteMap (Leaflet)"] -->|tiles| OSM["OpenStreetMap tile servers"]
```

## 5. External Integrations

| Integration | Direction | Purpose | Notes |
|---|---|---|---|
| **Backend REST API (NestJS)** | Outbound via `/api` | CRUD for routes, units, duties; conflict detection endpoint (`GET /duties/conflicts`) | Prefix-stripped reverse proxy: Vite dev proxy (`VITE_API_PROXY_TARGET`, default `localhost:3000`) or nginx `proxy_pass http://api:3000/`; Swagger at `/api/docs`, GraphQL at `/api/graphql`. |
| **Nominatim (OpenStreetMap)** | Direct from browser | Address search for route points (`jsonv2`, limit 5) | No API key; requests are user-triggered (never per keystroke), 8s abort timeout, tolerant parsing of malformed results. |
| **OSM map tiles** | Direct from browser | Basemap imagery for Leaflet maps | Standard Leaflet/OSM attribution applies. |

## 6. Deployment View

Multi-stage Docker build: `node:22-alpine` runs type-check + Vite production
build (`npm run build -w apps/web`, which gates on `tsc --noEmit`) inside `node:22-alpine`; only the static bundle (`dist/`) and `nginx.conf` are copied into the final `nginx:alpine` image.

```mermaid
flowchart LR
    DEV["Developer / CI"] -->|"docker build"| B["Build stage<br/>node:22-alpine<br/>npm ci + tsc + vite build"]
    B -->|dist/ artifacts| R["Runtime stage<br/>nginx:alpine :80"]
    U["Browser"] -->|"/ (SPA fallback)"| R
    U -->|"/api/*"| R
    R -->|proxy_pass, prefix stripped| API["api service :3000<br/>NestJS"]
```

**nginx responsibilities** (`apps/web/nginx.conf`):
- Serve hashed static assets from `/usr/share/nginx/html`.
- SPA history fallback: `try_files $uri $uri/ /index.html`.
- Reverse-proxy `/api/` → `http://api:3000/` with forwarded headers (`X-Real-IP`, `X-Forwarded-*`), keeping Swagger (`/api/docs`) and GraphQL (`/api/graphql`) reachable on the same origin.
- In development, Vite's dev server replicates this topology via its `/api` proxy (`vite.config.ts`), so application code is origin-agnostic (`BASE = '/api'`).

No secrets are baked into the image; the container exposes port 80 only and depends on a sibling `api` service on the Docker network (compose/orchestrator responsibility).

## 7. Module Dependency Views

Static analysis of the codebase confirms the intended layering: pages/components depend on the query-hook layer and pure utilities; no import cycles were detected. The core shared abstractions by connectivity are `formatWindow()`, `useInvalidator()`, and `useConflictPairs()` — i.e., time-window formatting and cache invalidation are the highest-fan-out concerns.

### UI composition & routing graph

```mermaid
flowchart LR
    subgraph shell["App shell"]
        MAIN("main.tsx") --> APP("App()")
        APP --> BANNER("ConflictsBanner")
        APP --> LP("RoutesListPage")
        APP --> DP("RouteDetailPage")
        APP --> CP("ConflictsPage")
    end
    subgraph detail["Route detail composition"]
        DP --> MAP("RouteMap / numberedIcon / FitBounds")
        DP --> PANEL("DutiesPanel")
        DP --> HOOKS_R("useRoute · useConflictPairs")
        PANEL --> HOOKS_D("useDeleteDuty")
        BANNER --> FMT("formatWindow")
        BANNER --> HOOKS_C("useConflictPairs")
    end
```

### Data-access graph

```mermaid
flowchart LR
    subgraph pages["Consumers"]
        RLP("RoutesListPage")
    end
    subgraph hooks["src/queries/hooks.ts"]
        QR("useRoutes") --- QCR("useCreateRoute")
        QDR("useDeleteRoute") --- INV("useInvalidator")
        QCR --- INV
        QUR("useUpdateRoute") --- INV
        QCD("useCreateDuty") --- INV
        QDD("useDeleteDuty") --- INV
    end
    subgraph apiLayer["src/lib/api.ts"]
        AE("ApiError")
        CLIENT("routes / units / duties namespaces")
    end
    types["src/lib/types.ts<br/>RouteListItem · RouteDetail · Unit · Duty · ConflictPair"]
    RLP --> QR & QCR & QDR
    hooks --> CLIENT
    CLIENT --> types
    AE -.->|thrown on non-2xx| CLIENT
```

### Form subsystems

```mermaid
flowchart LR
    DF("DutyForm") --> FH("format.ts:<br/>from/toLocalInputValue · DAY · TIME")
    DF --> QU("useUnits") & QCU("useCreateUnit") & QCD("useCreateDuty")
    RFM("RouteFormModal") --> VAL("validate()")
    RFM --> GEO("geocode.ts: searchPlaces → parseNominatim")
    GEO --> NOM["Nominatim HTTP API"]
    RFM --> T("types.ts: RoutePoint / GeoPlace")
```

## 8. Architectural Decisions & Observations

1. **Server-state-only caching.** All remote data lives in TanStack Query; components stay declarative and never own fetch logic. `staleTime: 5s` + single retry balances freshness and chatter.
2. **Blunt-but-safe invalidation.** Every mutation calls the shared `useInvalidator()` to bust all keys (`routes`, `route`, `units`, `conflicts`). This trades refetch volume for guaranteed consistency — appropriate at current scale; per-entity invalidation is the natural next optimization if datasets grow.
3. **Global conflict awareness.** `ConflictsBanner` mounts above the router, so overlapping-duty conflicts are visible on every screen without prop drilling; `useConflictPairs()` defaults to `[]` so consumers render safely while loading.
4. **Origin-agnostic API base.** Hardcoded relative `/api` prefix works identically under Vite dev proxy and nginx production proxy — zero environment-specific config in app code.
5. **Defensive boundaries at external
integration points. Nominatim payloads are sanitized field-by-field — `parseNominatim()` rejects null coordinates before numeric coercion (guarding against `Number(null) === 0` silently placing points at lat/lng `(0,0)`) and skips malformed entries while preserving order. Address search carries an 8s `AbortController` timeout with a distinct timeout error, and backend failures are normalized into `ApiError` (status + human-readable message, including joined validation arrays).

6. **Pure, testable core.** The highest-fan-out modules (`lib/format.ts`, `lib/geocode.ts`) are dependency-free functions, unit-tested directly by Jest (`format.spec.ts`, `geocode.spec.ts`) without DOM or component-rendering overhead.

7. **Healthy static-analysis profile.** No import cycles; dependencies flow strictly downward (pages → components → hooks → `api.ts` → `types.ts`); the high-connectivity nodes (`formatWindow()`, `useInvalidator()`, `useConflictPairs()`) are intentional shared abstractions, not accidental coupling.

## 9. Evolution Candidates

| Area | Current state | Natural next step |
|---|---|---|
| Cache invalidation | Global bust on any mutation | Per-key invalidation (`['route', id]`) once data volume warrants |
| Code splitting | Single bundled SPA | Route-level `React.lazy()` for map-heavy detail page |
| Error surfaces | Mutation consumers render `ApiError` | Router-level `errorBoundary` + retry affordances |
| Testing | Unit tests on pure libs | Component tests (React Testing Library) and E2E smoke over `/api` proxy |
| API typing | Hand-written interfaces in `types.ts` | Generate from backend OpenAPI schema (`/api/docs`) |