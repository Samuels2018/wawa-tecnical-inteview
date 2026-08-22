# Transport Planner (MVP)

Sistema de planificación de transporte: **rutas** (listas ordenadas de puntos geográficos), **unidades** (vehículos) y **duties** (asignación ruta + unidad + ventana horaria), con una garantía fuerte: *una misma unidad no puede tener dos duties cuyas ventanas se solapen*.

Además del CRUD, el editor de rutas integra **búsqueda de direcciones reales** (Nominatim/OpenStreetMap): escribís una dirección, elegís el resultado y el punto se agrega a la ruta con sus coordenadas — la integración de mapas va más allá de pintar puntos.

## Qué tiene de especial la regla de solapamiento

No es solo una validación en el servicio. Está garantizada en **dos capas**:

1. **Aplicación**: `DutiesService` consulta conflictos antes de insertar y responde `409 Conflict` con el detalle del duty que choca.
2. **Base de datos**: un constraint de exclusión GiST en PostgreSQL (`EXCLUDE USING gist ("unitId" WITH =, tstzrange("startAt","endAt") WITH &&)`) es el juez final. Si dos requests concurrentes pasan la capa 1 al mismo tiempo, exactamente uno commitea; el otro es rechazado por Postgres (SQLSTATE `23P01`) y mapeado a `409`. La integridad **no depende del camino feliz**.

Las ventanas son semiabiertas `[inicio, fin)`: un duty que termina 10:00 no conflicta con uno que empieza 10:00.

## Stack

| Capa | Tecnología |
|---|---|
| Monorepo | npm workspaces |
| Backend | NestJS 11 + Prisma + PostgreSQL 16 |
| API | REST (+ Swagger en `/docs`) y GraphQL (`/graphql`) sobre los mismos services |
| Frontend | React 19 + Vite + TanStack Query + react-router-dom |
| Mapa | Leaflet + react-leaflet (tiles OSM) + geocoding Nominatim (búsqueda de direcciones al armar rutas, sin API key) |
| Calidad | Biome (lint+format), Jest (unit + e2e), `npm audit` |

## Cómo levantarlo

Requisitos: Node ≥ 20, Docker.

### Modo 1 — todo en Docker

```bash
docker compose up --build
```

- Web: http://localhost:8080
- Swagger: http://localhost:8080/api/docs
- GraphQL: http://localhost:8080/api/graphql
- API directa: http://localhost:3000 (docs en `/docs`)

La primera vez, `api` aplica migraciones (`prisma migrate deploy`) antes de servir.

### Modo 2 — desarrollo local (hot reload)

```bash
# 1. Solo la base de datos en Docker
npm run db:up

# 2. Dependencias
npm install

# 3. Migraciones (usa DATABASE_URL de .env.example por defecto)
npm run db:migrate -w apps/api

# 4. API + web con recarga
npm run dev          # api :3000 · web :5173 (proxy /api → :3000)
```

Web: http://localhost:5173 · Swagger: http://localhost:3000/docs

> Tip: `cp .env.example .env` si querés personalizar URLs/credenciales locales. Sin `.env`, los defaults ya funcionan para desarrollo local.

### Tests

```bash
# Unit tests (no requieren BD)
npm test                       # api (43) + web (5)

# E2E (requieren Docker con el servicio db levantado)
npm run db:up
npm run test:e2e               # crea/migra transport_test automáticamente
```

El e2e incluye una **prueba de concurrencia**: 6 POST paralelos idénticos para la misma unidad producen exactamente 1 creado y 5 rechazados con `409`.

### Calidad

```bash
npm run lint        # biome check .
npm run lint:fix    # autofixes
npm audit           # árbol limpio: 0 vulnerabilidades conocidas al momento de entregar
```

Los gates corren solos vía **Husky** (se activan con `npm install`):

- **pre-commit** — `biome check --staged`: lint/format solo sobre los archivos del commit.
- **pre-push** — lint completo + unit tests (api + web) + builds de ambos apps. El e2e queda fuera por necesitar la BD en Docker; si tocaste la API, corré `npm run db:up && npm run test:e2e` antes de pushear.

## API en dos minutos

```bash
# Unidad
curl -s localhost:3000/units -H 'Content-Type: application/json' \
  -d '{"code":"UN-101"}'

# Ruta (los puntos viajan ordenados en el array)
curl -s localhost:3000/routes -H 'Content-Type: application/json' -d '{
  "name": "Corredor A",
  "points": [
    {"lat": -34.6037, "lng": -58.3816, "name": "Plaza de Mayo"},
    {"lat": -34.6118, "lng": -58.3960, "name": "Constitución"}
  ]
}'

# Duty 08:00→10:00 ✔
curl -s localhost:3000/duties -H 'Content-Type: application/json' -d '{
  "routeId": "<routeId>", "unitId": "<unitId>",
  "startAt": "2026-09-01T08:00:00Z", "endAt": "2026-09-01T10:00:00Z"
}'

# Duty solapado 09:00→11:00 ✘ → HTTP 409
curl -si localhost:3000/duties -H 'Content-Type: application/json' -d '{
  "routeId": "<routeId>", "unitId": "<unitId>",
  "startAt": "2026-09-01T09:00:00Z", "endAt": "2026-09-01T11:00:00Z"
}' | head -1
```

GraphQL (mismas reglas, mismos services):

```graphql
mutation {
  createDuty(input: { routeId: "...", unitId: "...", startAt: "2026-09-01T08:00:00Z", endAt: "2026-09-01T10:00:00Z" }) { id }
}
```

## Estructura

```
apps/
  api/
    prisma/
      schema.prisma                     # modelos
      migrations/..._init/migration.sql # DDL + constraint no_unit_overlap
    src/
      common/overlap.util.ts            # lógica pura de ventanas (testeada)
      routes/ units/ duties/            # módulos REST (controller/service/dto)
      graphql/                          # resolvers que delegan a los services
      health/ prisma/                   # infra
    test/                               # e2e supertest + global-setup (migra BD de test)
  web/src/
    lib/       # cliente HTTP tipado, formato fechas
    queries/   # hooks TanStack Query (invalidación cruzada CRUD)
    components/# mapa Leaflet, modales, panel de duties
    pages/     # lista, detalle, conflictos
docker/postgres-init/  # crea transport_test en el primer boot
biome.json             # lint/format único para ambos apps
```

## Qué quedó fuera (consciente)

Ver [README de producto](./DECISIONS.md) y la sección correspondiente más abajo en este archivo: autenticación, edición de duties desde UI, paginación, CI/CD, tests E2E de UI, i18n, soft-delete, límite máximo de duración de turnos.

## Decisiones de arquitectura

Resumidas en [DECISIONS.md](./DECISIONS.md): por qué PostgreSQL y no MongoDB (constraint de exclusión como garantía real bajo concurrencia), por qué REST+GraphQL sobre los mismos services, y qué corregimos al tooling propuesto por la IA.
