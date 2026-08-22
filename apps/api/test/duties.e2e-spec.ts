import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupSwagger } from '../src/common/swagger';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * End-to-end suite against the real schema (migrations applied by global-setup).
 * The centerpiece is the concurrency test: N simultaneous assignments for the
 * same unit and window must produce exactly one success — the rest 409 — no
 * matter whether application validation or the DB exclusion constraint wins.
 */
describe('Transport planner API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    setupSwagger(app);
    await app.init();

    prisma = app.get(PrismaService);
    // Clean slate so the suite is idempotent across runs.
    await prisma.$executeRawUnsafe('TRUNCATE "routes", "route_points", "units", "duties" CASCADE');
  });

  afterAll(async () => {
    await app.close();
  });

  const createUnit = async (code: string) => {
    const res = await request(app.getHttpServer()).post('/units').send({ code });
    expect(res.status).toBe(201);
    return res.body as { id: string; code: string };
  };

  const createRoute = async (
    points = [
      { lat: -34.6037, lng: -58.3816, name: 'A' },
      { lat: -34.6118, lng: -58.396, name: 'B' },
    ],
  ) => {
    const res = await request(app.getHttpServer())
      .post('/routes')
      .send({ name: 'E2E corridor', points });
    expect(res.status).toBe(201);
    return res.body as { id: string };
  };

  it('GET /health reports database connectivity', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'up' });
  });

  describe('routes CRUD reflected in queries', () => {
    let routeId: string;

    it('creates a route with ordered points', async () => {
      const res = await request(app.getHttpServer())
        .post('/routes')
        .send({
          name: 'Corridor 7',
          points: [
            { lat: -34.6, lng: -58.38 },
            { lat: -34.61, lng: -58.39, name: 'Stop B' },
            { lat: -34.62, lng: -58.4 },
          ],
        });
      expect(res.status).toBe(201);
      routeId = res.body.id;
      expect(res.body.points.map((p: { position: number }) => p.position)).toEqual([0, 1, 2]);
      expect(res.body.points[1]).toMatchObject({ name: 'Stop B' });
    });

    it('lists routes with points and duty counts', async () => {
      const res = await request(app.getHttpServer()).get('/routes');
      expect(res.status).toBe(200);
      const listed = (
        res.body as Array<{ id: string; points: unknown[]; _count?: { duties: number } }>
      ).find((r) => r.id === routeId);
      expect(listed).toBeDefined();
      expect(listed?.points).toHaveLength(3);
      expect(listed?._count?.duties).toBe(0);
    });

    it('replaces the point list on update', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/routes/${routeId}`)
        .send({
          name: 'Corridor 7 extended',
          points: [
            { lat: -34.7, lng: -58.5 },
            { lat: -34.71, lng: -58.51 },
          ],
        });
      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Corridor 7 extended');
      expect(res.body.points).toHaveLength(2);

      const fetched = await request(app.getHttpServer()).get(`/routes/${routeId}`);
      expect(fetched.status).toBe(200);
      expect(fetched.body.points).toHaveLength(2);
    });

    it('rejects invalid payloads', async () => {
      const badLat = await request(app.getHttpServer())
        .post('/routes')
        .send({
          points: [
            { lat: 999, lng: 0 },
            { lat: 0, lng: 0 },
          ],
        });
      expect(badLat.status).toBe(400);

      const tooFewPoints = await request(app.getHttpServer())
        .post('/routes')
        .send({ points: [{ lat: 0, lng: 0 }] });
      expect(tooFewPoints.status).toBe(400);

      const unknownField = await request(app.getHttpServer())
        .post('/routes')
        .send({
          points: [
            { lat: 0, lng: 0 },
            { lat: 1, lng: 1 },
          ],
          hack: true,
        });
      expect(unknownField.status).toBe(400);
    });

    it('404s on unknown ids', async () => {
      const missing = '00000000-0000-4000-8000-000000000000';
      const res = await request(app.getHttpServer()).get(`/routes/${missing}`);
      expect(res.status).toBe(404);
    });
  });

  describe('duty overlap rule', () => {
    const day = '2026-03-10';

    it('rejects endAt <= startAt with 400', async () => {
      const unit = await createUnit(`UN-${Date.now()}-bad`);
      const route = await createRoute();
      const zero = await request(app.getHttpServer())
        .post('/duties')
        .send({
          routeId: route.id,
          unitId: unit.id,
          startAt: `${day}T08:00Z`,
          endAt: `${day}T08:00Z`,
        });
      expect(zero.status).toBe(400);

      const negative = await request(app.getHttpServer())
        .post('/duties')
        .send({
          routeId: route.id,
          unitId: unit.id,
          startAt: `${day}T09:00Z`,
          endAt: `${day}T08:00Z`,
        });
      expect(negative.status).toBe(400);
    });

    it('assigns non-overlapping duties to the same unit (touching windows allowed)', async () => {
      const unit = await createUnit(`UN-${Date.now()}-touch`);
      const route = await createRoute();

      const first = await request(app.getHttpServer())
        .post('/duties')
        .send({
          routeId: route.id,
          unitId: unit.id,
          startAt: `${day}T08:00Z`,
          endAt: `${day}T10:00Z`,
        });
      expect(first.status).toBe(201);

      const touching = await request(app.getHttpServer())
        .post('/duties')
        .send({
          routeId: route.id,
          unitId: unit.id,
          startAt: `${day}T10:00Z`,
          endAt: `${day}T12:00Z`,
        });
      expect(touching.status).toBe(201);
    });

    it('same window on a different unit is fine', async () => {
      const unitA = await createUnit(`UN-${Date.now()}-a`);
      const unitB = await createUnit(`UN-${Date.now()}-b`);
      const route = await createRoute();

      const first = await request(app.getHttpServer())
        .post('/duties')
        .send({
          routeId: route.id,
          unitId: unitA.id,
          startAt: `${day}T14:00Z`,
          endAt: `${day}T16:00Z`,
        });
      expect(first.status).toBe(201);

      const second = await request(app.getHttpServer())
        .post('/duties')
        .send({
          routeId: route.id,
          unitId: unitB.id,
          startAt: `${day}T14:00Z`,
          endAt: `${day}T16:00Z`,
        });
      expect(second.status).toBe(201);
    });

    it('rejects an overlapping window with 409 naming the conflicting duty', async () => {
      const unit = await createUnit(`UN-${Date.now()}-conflict`);
      const route = await createRoute();

      const first = await request(app.getHttpServer())
        .post('/duties')
        .send({
          routeId: route.id,
          unitId: unit.id,
          startAt: `${day}T18:00Z`,
          endAt: `${day}T20:00Z`,
        });
      expect(first.status).toBe(201);

      const second = await request(app.getHttpServer())
        .post('/duties')
        .send({
          routeId: route.id,
          unitId: unit.id,
          startAt: `${day}T19:00Z`,
          endAt: `${day}T21:00Z`,
        });
      expect(second.status).toBe(409);
      expect(String(second.body.message)).toContain(first.body.id);

      // Containment also conflicts.
      const containing = await request(app.getHttpServer())
        .post('/duties')
        .send({
          routeId: route.id,
          unitId: unit.id,
          startAt: `${day}T17:00Z`,
          endAt: `${day}T22:00Z`,
        });
      expect(containing.status).toBe(409);
    });

    it('updating a duty keeps its own slot conflict-free but rejects collisions', async () => {
      const unit = await createUnit(`UN-${Date.now()}-upd`);
      const route = await createRoute();

      const dutyA = await request(app.getHttpServer()).post('/duties').send({
        routeId: route.id,
        unitId: unit.id,
        startAt: '2026-03-11T08:00Z',
        endAt: '2026-03-11T10:00Z',
      });
      const dutyB = await request(app.getHttpServer()).post('/duties').send({
        routeId: route.id,
        unitId: unit.id,
        startAt: '2026-03-11T12:00Z',
        endAt: '2026-03-11T14:00Z',
      });
      expect(dutyA.status).toBe(201);
      expect(dutyB.status).toBe(201);

      // Extending A up to exactly the start of B is legal (half-open windows).
      const extend = await request(app.getHttpServer())
        .patch(`/duties/${dutyA.body.id}`)
        .send({ endAt: '2026-03-11T12:00Z' });
      expect(extend.status).toBe(200);

      // Extending into B is rejected.
      const collide = await request(app.getHttpServer())
        .patch(`/duties/${dutyA.body.id}`)
        .send({ endAt: '2026-03-11T13:00Z' });
      expect(collide.status).toBe(409);
    });

    it('deleting a route cascades its duties', async () => {
      const unit = await createUnit(`UN-${Date.now()}-cascade`);
      const route = await createRoute();
      const duty = await request(app.getHttpServer()).post('/duties').send({
        routeId: route.id,
        unitId: unit.id,
        startAt: '2026-03-12T08:00Z',
        endAt: '2026-03-12T09:00Z',
      });
      expect(duty.status).toBe(201);

      const removed = await request(app.getHttpServer()).delete(`/routes/${route.id}`);
      expect(removed.status).toBe(204);

      const gone = await prisma.duty.findUnique({ where: { id: duty.body.id as string } });
      expect(gone).toBeNull();
    });

    it('blocks deleting a unit that still has duties (409)', async () => {
      const unit = await createUnit(`UN-${Date.now()}-restrict`);
      const route = await createRoute();
      const duty = await request(app.getHttpServer()).post('/duties').send({
        routeId: route.id,
        unitId: unit.id,
        startAt: '2026-03-12T15:00Z',
        endAt: '2026-03-12T16:00Z',
      });
      expect(duty.status).toBe(201);

      const res = await request(app.getHttpServer()).delete(`/units/${unit.id}`);
      expect(res.status).toBe(409);

      const cleanup = await request(app.getHttpServer()).delete(`/duties/${duty.body.id}`);
      expect(cleanup.status).toBe(204);
      await expect(request(app.getHttpServer()).delete(`/units/${unit.id}`)).resolves.toMatchObject(
        {
          status: 204,
        },
      );
    });
  });

  describe('integrity under concurrency', () => {
    it('N parallel identical assignments → exactly one succeeds, the rest get 409', async () => {
      const unit = await createUnit(`RACE-${Date.now()}`);
      const route = await createRoute();
      const payload = {
        routeId: route.id,
        unitId: unit.id,
        startAt: '2026-04-01T10:00Z',
        endAt: '2026-04-01T12:00Z',
      };

      const attempts = Array.from({ length: 6 }, () =>
        request(app.getHttpServer()).post('/duties').send(payload),
      );
      const results = await Promise.all(attempts);

      const statuses = results.map((r) => r.status);
      expect(statuses.filter((s) => s === 201)).toHaveLength(1);
      expect(statuses.filter((s) => s === 409)).toHaveLength(5);
      expect(statuses.every((s) => s !== 500)).toBe(true);

      const stored = await prisma.duty.findMany({ where: { unitId: unit.id } });
      expect(stored).toHaveLength(1);
    });

    it('parallel assignments across DIFFERENT units all succeed', async () => {
      const route = await createRoute();
      const units = await Promise.all(
        ['P1', 'P2', 'P3', 'P4'].map((suffix) => createUnit(`PAR-${suffix}-${Date.now()}`)),
      );

      const results = await Promise.all(
        units.map((unit) =>
          request(app.getHttpServer()).post('/duties').send({
            routeId: route.id,
            unitId: unit.id,
            startAt: '2026-04-02T10:00Z',
            endAt: '2026-04-02T11:00Z',
          }),
        ),
      );
      expect(results.every((r) => r.status === 201)).toBe(true);
    });
  });

  it('conflict report endpoint stays consistent with the invariant', async () => {
    const res = await request(app.getHttpServer()).get('/duties/conflicts');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    // With the exclusion constraint in force, overlapping pairs cannot exist:
    // this endpoint is defense-in-depth reporting, not the enforcement layer.
    expect(res.body).toEqual([]);
  });

  it('exposes Swagger docs', async () => {
    const res = await request(app.getHttpServer()).get('/docs-json');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ openapi: expect.any(String), paths: expect.anything() });
  });

  it('exposes GraphQL endpoint', async () => {
    const res = await request(app.getHttpServer())
      .post('/graphql')
      .send({ query: '{ __typename }' })
      .set('Content-Type', 'application/json');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ __typename: 'Query' });
  });
});
