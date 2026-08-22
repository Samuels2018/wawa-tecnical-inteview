# Transport Planner API — Setup Guide

This guide walks you through setting up and running the **Transport Planner API** locally. It is a **NestJS** backend backed by **PostgreSQL** via **Prisma**, exposing both **REST** endpoints (units, routes, duties, health) and a **GraphQL** API (Apollo Server), with interactive **OpenAPI/Swagger** documentation.

---

## Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| **Node.js** | 22.x | The Docker image builds on `node:22-alpine`; use Node 22 locally to match. |
| **npm** | 10+ | Ships with Node 22. The repo uses **npm workspaces**, so npm (not yarn/pnpm) is required. |
| **PostgreSQL** | 14+ | Any reachable instance works: local install, Homebrew service, or a Docker container. |
| **Docker** (optional) | latest | Only needed if you prefer containerized runs or a containerized Postgres. |

Verify your toolchain:

```bash
node -v   # v22.x
npm -v    # 10.x
psql --version
```

> **Monorepo note:** this repository is an npm-workspaces monorepo. The API lives in `apps/api` and a web client lives in `apps/web`. All commands below are run from the repository root unless stated otherwise, using `-w apps/api` to target the API workspace.

---

## Install Dependencies

Install **everything from the repository root** — do not `npm install` inside `apps/api` alone:

```bash
# From the repo root
npm install
```

For a reproducible, lockfile-exact install (recommended, mirrors CI/Docker):

```bash
npm ci --include=dev
```

Why from the root?

- npm workspaces need every workspace manifest (`apps/api/package.json`, `apps/web/package.json`) present to resolve the dependency graph correctly — the same reason the Dockerfile copies all manifests before running `npm ci`.
- Dev tooling (`typescript`, `prisma`, `jest`, `concurrently`) lives in devDependencies and is required to build and develop.

After installing, verify the toolchain resolves inside the workspace:

```bash
npx prisma --version
npx tsc --version
```

---

## Required Environment Variables

The application reads configuration from environment variables (typically provided via an `apps/api/.env` file or exported in your shell).

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | ✅ Yes | — | Prisma connection string for PostgreSQL. Used by the Prisma Client (`PrismaService`), by migration commands, and by the E2E test harness. Format: `postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public` |
| `PORT` | ❌ No | `3000` | HTTP port the NestJS app listens on. |
| `NODE_ENV` | ❌ No | `development` | Standard Node environment flag (`development` / `production` / `test`). |

### Variable details

**`DATABASE_URL`**
- The only strictly required variable — the app cannot boot without a reachable PostgreSQL instance.
- Must be URL-encoded if the password contains special characters (e.g., `@` → `%40`).
- Appending `?connection_limit=N&pool_timeout=S` lets you tune Prisma's connection pool for constrained environments.
- The E2E suite (`test/global-setup.cjs`) uses this variable to provision its test database before tests run.

**`PORT`**
- If unset, the server falls back to Nest's conventional port `3000`.
- Useful when running multiple services side-by-side or when `3000` is occupied.

**`NODE_ENV`**
- Leave as `development` locally. Set to `production` when running the compiled `dist/` output in a production-like context.

### Example `.env`

Create `apps/api/.env` (never commit it):

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/transport_planner?schema=public"
PORT=3000
NODE_ENV=development
```

---

## Database Setup

1. **Start PostgreSQL.** With Docker, a one-liner works well:

   ```bash
   docker run --name transport-pg \
     -e POSTGRES_PASSWORD=postgres \
     -e POSTGRES_DB=transport_planner \
     -p 5432:5432 \
     -d postgres:16
   ```

2. **Apply the schema.** Migrations live in `apps/api/prisma/migrations/` (initial migration: `20260821000000_init`). From `apps/api`:

   ```bash
   cd apps/api

   # Generate the typed Prisma Client into node_modules
   npx prisma generate

   # Apply migrations (use `migrate dev` when iterating on the schema)
   npx prisma migrate deploy
   ```

3. *(Optional)* Explore data with Prisma Studio:

   ```bash
   npx prisma studio
   ```

---

## Run Locally

All commands below are executed from the **repository root** unless noted.

### Development mode (recommended)

```bash
npm run dev -w apps/api
```

What happens under the hood:

- `concurrently` launches two processes:
  1. **tsc** watches TypeScript sources (`tsconfig.build.json`) and continuously emits JavaScript into `dist/`.
  2. A small shell loop waits until `dist/main.js` exists, then starts **Node with `--watch`**, which restarts the server whenever recompiled output changes.

You get incremental TypeScript compilation plus automatic server restarts — edit code under `apps/api/src/` and the API reloads itself.

### Production-style run (compiled output)

```bash
npm run build -w apps/api   # cleans dist/, then tsc -p tsconfig.build.json
npm start -w apps/api       # node dist/main.js
```

Useful for verifying the exact artifact that gets deployed.

### Using Docker

The provided multi-stage `Dockerfile` builds the API image:

```bash
# Build from the repo root
docker build -t transport-planner-api .

# Run — inject configuration at runtime
docker run --rm -p 3000:3000 \
  -e DATABASE_URL="postgresql://user:pass@host.docker.internal:5432/transport_planner?schema=public" \
  -e PORT=3000 \
  transport-planner-api
```

Notes on the image:

- The **build stage** installs all workspace manifests, runs `npm ci --include=dev`, generates the Prisma Client, and compiles TypeScript.
- The **runtime stage** ships only what's needed to execute `dist/main.js`; configuration such as `DATABASE_URL` and `PORT` is expected to be supplied via `-e` flags or `--env-file`.

---

## Verify the Installation

Once the server is up (`npm run dev` or `npm start`):

```bash
# Health check
curl http://localhost:3000/health
```

Then explore the two API surfaces:

- **REST + OpenAPI:** interactive Swagger documentation is mounted by `setupSwagger()` at bootstrap (see `src/common/swagger.ts` for the configured path).
- **GraphQL:** Apollo-based GraphQL endpoint (default route `/graphql`) with queries/mutations/resolvers for `units`, `routes`, and `duties`.

---

## Testing

Unit and E2E tests are wired through Jest configs inside `apps/api`:

```bash
# Unit tests (services, utilities)
npm test -w apps/api

# End-to-end tests (boots the full AppModule over HTTP)
npm run test:e2e -w apps/api
```

About the E2E harness:

- `test/jest-e2e.json` drives the suite against specs in `test/*.e2e-spec.ts` (currently `test/duties.e2e-spec.ts`).
- Before tests run, `test/global-setup.cjs` executes its `ensureDatabase()` routine, provisioning the database referenced by `DATABASE_URL` so migrations/state are ready.
- `test/env.cjs` supplies test-specific environment wiring.
- The E2E specs import the real `AppModule`, `PrismaService`, and `setupSwagger()` — i.e., they exercise the actual stack, not mocks.

---

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Prisma error `P1001: Can't reach database server` | Postgres isn't running, wrong host/port, or bad credentials in `DATABASE_URL`. |
| App fails to start immediately after `npm run dev` | Normal — the watcher waits for `tsc` to emit `dist/main.js` first; startup follows within a few seconds. |
| `409 Conflict` responses when creating/updating duties | Expected domain behavior: overlapping duty windows are rejected (see `src/common/overlap.util.ts` and the DutiesService conflict checks). |
| Port already in use | Change `PORT` in your `.env` or stop the process bound to `3000`. |
| Prisma types missing after fresh clone | Run `npx prisma generate` inside `apps/api` before building. |

---

## Quick Start Summary

```bash
git clone <repo-url> && cd <repo>
npm ci --include=dev                       # install workspace deps
cp apps/api/.env.example apps/api/.env 2>/dev/null || true   # then edit .env
docker run --name transport-pg -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=transport_planner -p 5432:5432 -d postgres:16
npm run dev -w apps/api                    # compile + serve with hot reload
curl http://localhost:3000/health          # verify
```