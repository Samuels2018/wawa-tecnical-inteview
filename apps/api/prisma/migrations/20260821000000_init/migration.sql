-- Transport Planner initial schema.
-- Hand-written (not `prisma migrate dev` output) so that the duty-overlap integrity
-- guarantee ships in the very first migration and applies identically everywhere.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------------------------- tables ----------------------------

CREATE TABLE "routes" (
    "id" UUID NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "routes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "route_points" (
    "id" TEXT NOT NULL,
    "routeId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "name" TEXT,

    CONSTRAINT "route_points_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "units" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "units_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "duties" (
    "id" UUID NOT NULL,
    "routeId" UUID NOT NULL,
    "unitId" UUID NOT NULL,
    "startAt" TIMESTAMPTZ(3) NOT NULL,
    "endAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "duties_pkey" PRIMARY KEY ("id")
);

-- ---------------------------- indexes ----------------------------

CREATE UNIQUE INDEX "units_code_key" ON "units"("code");
CREATE INDEX "route_points_routeId_position_idx" ON "route_points"("routeId", "position");
CREATE INDEX "duties_unitId_startAt_endAt_idx" ON "duties"("unitId", "startAt", "endAt");
CREATE INDEX "duties_routeId_idx" ON "duties"("routeId");

-- ---------------------------- foreign keys ----------------------------

ALTER TABLE "route_points"
    ADD CONSTRAINT "route_points_routeId_fkey"
    FOREIGN KEY ("routeId") REFERENCES "routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "duties"
    ADD CONSTRAINT "duties_routeId_fkey"
    FOREIGN KEY ("routeId") REFERENCES "routes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A unit with assigned duties cannot be deleted: history must stay coherent.
ALTER TABLE "duties"
    ADD CONSTRAINT "duties_unitId_fkey"
    FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------- business integrity ----------------------------
-- THE core rule of the exercise: a single unit must never hold two duties whose
-- time windows overlap. Enforced as a database-level exclusion constraint so the
-- invariant holds even when concurrent requests race past application checks
-- (PostgreSQL error 23P01, mapped to HTTP 409 by the API).
-- Half-open range [startAt, endAt): touching windows are allowed.

ALTER TABLE "duties"
    ADD CONSTRAINT "no_unit_overlap"
    EXCLUDE USING gist (
        "unitId" WITH =,
        tstzrange("startAt", "endAt") WITH &&
    );
