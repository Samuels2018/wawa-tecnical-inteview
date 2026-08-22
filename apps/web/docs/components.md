# Frontend Documentation — `apps/web`

React 19 + Vite SPA for planning geographic **routes** (ordered waypoints), assigning time-windowed **duties** to **units**, and detecting duty **conflicts** (overlapping windows per unit).

**Tech stack:** React 19 · TypeScript · React Router v7 · TanStack React Query v5 · react-leaflet/Leaflet 1.9 (OpenStreetMap tiles) · Nominatim geocoding · Vite build (`tsc --noEmit` type-check gate).

---

## 1. Routing Map

Router is mounted in `src/main.tsx` via `<BrowserRouter>`; route table is declared in `src/App.tsx`.

| Route path | Page component | Purpose |
|---|---|---|
| `/` | `RoutesListPage` | List all routes, create/delete routes |
| `/routes/:id` | `RouteDetailPage` | Route map, ordered points, duties management |
| `/conflicts` | `ConflictsPage` | Table of overlapping duty pairs across units |

No nested layouts; a global `<ConflictsBanner />` renders above the router on every screen.

---

## 2. Component Tree

```
main.tsx
└── <BrowserRouter>                          # src/main.tsx
    └── <App>                                # src/App.tsx
        ├── <QueryClientProvider>            # TanStack Query context
        ├── <ConflictsBanner/>               # global alert, all routes
        └── <Routes>
            ├── "/"        → <RoutesListPage>
            │   ├── header (+ "New route" button)
            │   ├── routes table (<Link>, delete buttons)
            │   ├── conflicts hint banner (<Link> → "/conflicts")
            │   └── [creating] <RouteFormModal/>
            │       └── geosearch + point-row editor
            ├── "/routes/:id" → <RouteDetailPage>
            │   ├── breadcrumb nav
            │   ├── <ConflictsBanner/>
            │   ├── <RouteMap points={...}/>          # Leaflet map
            │   │   └── <FitBounds/>                  # internal helper
            │   ├── Points card (<ol>)
            │   ├── <DutiesPanel duties conflicts/>
            │   ├── <DutyForm routeId/>
            │   └── [editing] <RouteFormModal initial={...}/>
            └── "/conflicts" → <ConflictsPage>
                └── conflict-pairs table
```

---

## 3. Pages

### 3.1 `RoutesListPage`
- **File:** `src/pages/RoutesListPage.tsx`
- **Route path:** `/`
- **Purpose & responsibilities:**
  - Entry page: lists every route in a sortable-looking table (Name / Points count / Duties count / Preview of first→last waypoint).
  - Opens `RouteFormModal` to create a new route.
  - Deletes a route behind a `window.confirm` guard; surfaces mutation errors in an error banner.
  - Shows a hint banner with the number of conflicts and a link to `/conflicts`.
- **Props / inputs:** none (URL-less root page).
- **State:** `creating: boolean` (modal visibility). Server data via `useRoutes()`, `useConflicts()`, mutations `useCreateRoute()`, `useDeleteRoute()`.
- **Sub-components used:** `RouteFormModal`.
- **Internal helper:** `describeWindow(points)` — renders `"first → last"` waypoint preview string.

### 3.2 `RouteDetailPage`
- **File:** `src/pages/RouteDetailPage.tsx`
- **Route path:** `/routes/:id` (`id` from `useParams`)
- **Purpose & responsibilities:**
  - Loads a single route (`useRoute(id)`), with loading / error / back-link states.
  - Two-column layout: Leaflet map on the left; side panel with ordered points list, duties panel, and duty-assignment form on the right.
  - Filters global `ConflictPair[]` down to pairs where **both** duties belong to this route, passes them to `DutiesPanel`.
  - Opens `RouteFormModal` pre-filled (`initial`) to edit name/points via PATCH.
- **Props / inputs:** URL param `id: string`.
- **State:** `editing: boolean`. Queries/mutations: `useRoute`, `useConflictPairs`, `useUpdateRoute`.
- **Sub-components used:** `ConflictsBanner`, `RouteMap`, `DutiesPanel`, `DutyForm`, `RouteFormModal`.

### 3.3 `ConflictsPage`
- **File:** `src/pages/ConflictsPage.tsx`
- **Route path:** `/conflicts`
- **Purpose & responsibilities:**
  - Full report of overlapping duty windows per unit (pairs already detected by the API).
  - Table columns: Unit code, Duty A (`id.slice(0,8)` + formatted window + optional route name), Duty B (same shape).
  - Empty state: “No conflicts” card.
- **Props / inputs:** none.
- **Data:** `useConflictPairs()` (derived hook returning `ConflictPair[]`), plus `formatWindow()` for display.
- **Sub-components used:** none (pure table markup).

---

## 4. Shared Components (`src/components/`)

### 4.1 `ConflictsBanner`
- **File:** `src/components/ConflictsBanner.tsx`
- **Purpose:** Global `role="alert"` banner rendered above the router on **every** screen; lists up to 5 conflict pairs (“…and N more”), each showing unit code, truncated duty IDs, and formatted windows. Renders nothing when there are no conflicts.
- **Props / inputs:** none (self-fetching via `useConflictPairs()`).
- **Sub-components:** none.

### 4.2 `RouteFormModal`
- **File:** `src/components/RouteFormModal.tsx`
- **Purpose:** Modal dialog (create/edit route): route name field plus an **ordered points editor** (add/remove/reorder rows of lat/lng/name), an address geosearch against Nominatim, and client-side validation before submit.
- **Props / inputs:**

  | Prop | Type | Notes |
  |---|---|---|
  | `title` | `string` | Dialog heading / aria-label |
  | `initial?` | `{ name?: string \| null; points?: RoutePoint[] }` | Prefill for edit mode |
  | `submitLabel` | `string` | e.g. “Create route” / “Save changes” |
  | `pending` | `boolean` | Disables submit while saving |
  | `error` | `string \| null` | Server-side error shown in banner |
  | `onSubmit(values)` | `(values: { name: string \| null; points: Array<{lat,lng,name?}> }) => void` | Emits trimmed/null-normalized values |
  | `onClose()` | `() => void` | Cancel / overlay dismissal |

- **Local state:** `name`, `rows` (string-based lat/lng/name tuples, min 2 rows enforced by disabling remove), `query/searching/results/searchError` for the geosearch (explicit button/Enter trigger, never per keystroke).
- **Validation (`validate`):** ≥ 2 points; lat ∈ [-90, 90], lng ∈ [-180, 180]; required fields; error message surfaced inline as a hint.
- **Sub-components:** none (uses `searchPlaces()` from `src/lib/geocode.ts`; index-keyed controlled rows by design).

### 4.3 `RouteMap`
- **File:** `src/components/RouteMap.tsx`
- **Purpose:** Leaflet map visualizing the route polyline and numbered stop markers with tooltips. Fits viewport to the points whenever they change.
- **Props / inputs:** `points: RoutePoint[]` (`{ id?, position?, lat, lng, name? }`).
- **Behavior details:**
  - `numberedIcon(position)` builds a `DivIcon` badge per stop order.
  - Internal `FitBounds` helper (`useMap` + effect): 0 points → default view `[-34.6, -58.44] @ zoom 12` (Buenos Aires); 1 point → center at that point @ zoom 14; ≥2 points → `fitBounds` with `[40,40]` padding.
  - Empty state text below the map when no points exist.
- **Sub-components:** `FitBounds` (module-private), react-leaflet primitives: `MapContainer`, `TileLayer` (OpenStreetMap), `Polyline`, `Marker`, `Tooltip`.

### 4.4 `DutiesPanel`
- **File:** `src/components/DutiesPanel.tsx`
- **Purpose:** Card listing the route’s duties with unit code/label, formatted time window, and delete action. Marks duties whose IDs appear in any conflict pair with an “overlap” badge; shows a ⚠ conflict count badge in the heading.
- **Props / inputs:**

  | Prop | Type |
  |---|---|
  | `duties` | `Duty[]` |
  | `conflicts` | `ConflictPair[]` |

- **State/data:** deletion via `useDeleteDuty()` mutation; its error surfaces as an inline banner (`ApiError.message` preferred).
- **Sub-components:** none.

### 4.5 `DutyForm`
- **File:** `src/components/DutyForm.tsx`
- **Purpose:** Form to assign a duty (unit + start/end datetime window) to the current route, including an inline unit creator for new codes.
- **Props / inputs:** `routeId: string`.
- **Local state:** `unitId`, `startAt`/`endAt` (default window = next full hour → +2 h, computed once via `inTwoHours()`), `newCode`.
- **Behavior:**
  - Unit `<select>` fed by `useUnits()`; creating a unit auto-selects it (`useCreateUnit`).
  - Datetimes are converted with `fromLocalInputValue()` so absolute ISO instants are sent to the API.
  - Conflict rejections (HTTP 409 from the DB constraint) render as a softer `.warn` banner.
- **Sub-components:** none (queries: `useUnits`, `useCreateUnit`, `useCreateDuty`).

---

## 5. State Management

The app uses a **two-tier state model** — no Redux/Zustand/global store:

### 5.1 Server state — TanStack React Query (`src/queries/hooks.ts`)

Single `QueryClient` created once in `App` with defaults:

```ts
staleTime: 5_000,   // refetch at most once per 5s
retry: 1,
```

**Query keys** (exported as `keys`):

| Key | Hook | Endpoint (via `src/lib/api.ts`) |
|---|---|---|
| `['routes']` | `useRoutes()` | `GET /api/routes` → `RouteListItem[]` |
| `['route', id]` | `useRoute(id)` (enabled only if `id` truthy) | `GET /api/routes/:id` → `RouteDetail` |
| `['units']` | `useUnits()` | `GET /api/units` → `Unit[]` |
| `['conflicts']` | `useConflicts()` | `GET /api/duties/conflicts` → `ConflictPair[]` |

**Mutations** (all invalidate aggressively on success through shared `useInvalidator()`, which invalidates `routes`, `units`, `conflicts`, and every `['route']` entry):

| Hook | Action | Used by |
|---|---|---|
| `useCreateRoute()` | `POST /api/routes` | `RoutesListPage` |
| `useUpdateRoute()` | `PATCH /api/routes/:id` | `RouteDetailPage` |
| `useDeleteRoute()` | `DELETE /api/routes/:id` | `RoutesListPage` |
| `useCreateUnit()` | `POST /api/units` | `DutyForm` |
| `useDeleteUnit()` | `DELETE /api/units/:id` | (available, unused in UI) |
| `useCreateDuty()` | `POST /api/duties` | `DutyForm` |
| `useDeleteDuty()` | `DELETE /api/duties/:id` | `DutiesPanel` |

Derived hook: `useConflictPairs(): ConflictPair[]` — unwraps the conflicts query to an array (`data ?? []`), consumed by `ConflictsBanner`, `RouteDetailPage`, `ConflictsPage`.

Errors are typed: `ApiError` (from `src/lib/api.ts`) carries `status`; UI prefers `ApiError.message` (server-provided, incl. joined validation arrays) over generic fallbacks. 409 responses get special “warn” styling in `DutyForm`.

### 5.2 Local UI state — `useState` per component

| Component | State | Controls |
|---|---|---|
| `RoutesListPage` | `creating` | Create-route modal visibility |
| `RouteDetailPage` | `editing` | Edit-route modal visibility |
| `RouteFormModal` | `name`, `rows`, `query`, `searching`, `results`, `searchError` | Form fields + Nominatim search lifecycle |
| `DutyForm` | `unitId`, `startAt`, `endAt`, `newCode` | Duty assignment form |

### 5.3 Domain types (`src/lib/types.ts`)

```ts
RoutePoint { id, position, lat, lng, name? }
Unit       { id, code, label?, _count?: { duties } }
Duty       { id, routeId, unitId, startAt, endAt, route?, unit? }
RouteListItem { id, name?, points, _count?: { duties } }
RouteDetail   { id, name?, points, duties, _count?: { duties } }
ConflictPair  { unitId, a: Duty, b: Duty }
GeoPlace      { label, lat, lng }        // from lib/geocode.ts
```

Example payloads (illustrative, inferred from types):

```jsonc
// GET /api/routes
[
  {
    "id": "b3f2c1a4-…",
    "name": "Corridor A — North branch",
    "points": [
      { "id": "p1", "position": 0, "lat": -34.6037, "lng": -58.3816, "name": "Obelisco" },
      { "id": "p2", "position": 1, "lat": -34.6118, "lng": -58.3960, "name": null }
    ],
    "_count": { "duties": 2 }
  }
]

// GET /api/duties/conflicts
[
  {
    "unitId": "u-101",
    "a": { "id": "d1a2…", "routeId": "r1", "unitId": "u-101",
           "startAt": "2026-08-22T11:00:00.000Z", "endAt": "2026-08-22T15:00:00.000Z",
           "route": { "name": "Corridor A" }, "unit": { "code": "UN-101", "label": "Truck 1" } },
    "b": { "id": "d9f0…", "startAt": "2026-08-22T14:00:00.000Z", "endAt": "2026-08-22T18:00:00.000Z" }
  }
]
```

---

## 6. Supporting Libraries (`src/lib/`)

| Module | Exports | Responsibility |
|---|---|---|
| `api.ts` | `ApiError`, `api` (routes/units/duties), `DutyPayload` | Thin fetch wrapper over `/api/*` (nginx-proxied); JSON errors normalized to `ApiError(message, status)`; handles 204. |
| `geocode.ts` | `GeoPlace`, `parseNominatim`, `searchPlaces(query, timeoutMs=8000)` | Nominatim `format=jsonv2` search, limit 5, AbortController timeout; tolerates junk entries, rejects null coords before coercion (avoids silent (0,0) placement). |
| `format.ts` | `formatWindow`, `toLocalInputValue`, `fromLocalInputValue` | `es-AR` date formatting (“21 ago 08:00 → 21 ago 12:00”, second date omitted when same day); `<input type="datetime-local">` ↔ absolute ISO instant conversion. Unit-tested in `format.spec.ts` / `geocode.spec.ts`. |

---

## 7. Build & Deployment Notes

- **Entry chain:** `index.html` → `src/main.tsx` (`StrictMode` + `BrowserRouter`) → `src/App.tsx`.
- **Build:** `tsc --noEmit && vite build` → static assets served by nginx (`apps/web/nginx.conf`); `/api/*` proxied to the backend container, which is why the frontend uses the relative base `/api`.
- **External services:** OpenStreetMap raster tiles (`tile.openstreetmap.org`) and Nominatim geocoding — both keyless, user-triggered per usage policy.