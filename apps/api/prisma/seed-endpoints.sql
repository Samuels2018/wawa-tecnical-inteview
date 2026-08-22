-- Seed data aligned with apps/api/docs/endpoints.md examples.
-- Safe to run multiple times.

INSERT INTO "units" ("id", "code", "label", "createdAt")
VALUES
  ('1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed', 'UN-101', 'Mercedes 915 - door 2', NOW()),
  ('7c3e8f4a-2b1c-4e7d-9a6f-2d5c8b1e9f03', 'UN-202', 'Volvo B270F', NOW()),
  ('4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11', 'UN-303', 'Iveco 170E', NOW())
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "routes" ("id", "name", "createdAt", "updatedAt")
VALUES
  ('9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d', 'Harbor Loop', NOW(), NOW()),
  ('3d2e1f0a-9c8b-7a6b-5c4d-3e2f1a0b9c8d', 'Downtown Express', NOW(), NOW()),
  ('5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d', 'Riverside Patrol', NOW(), NOW())
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "route_points" ("id", "routeId", "position", "lat", "lng", "name")
VALUES
  ('cmf0abc001', '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d', 0, 40.7128, -74.0060, 'A'),
  ('cmf0abc002', '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d', 1, 40.7138, -74.0070, 'B'),
  ('cmf0abc003', '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d', 2, 40.7150, -74.0055, 'C'),
  ('cmf0abc011', '3d2e1f0a-9c8b-7a6b-5c4d-3e2f1a0b9c8d', 0, 40.7200, -74.0020, 'D'),
  ('cmf0abc012', '3d2e1f0a-9c8b-7a6b-5c4d-3e2f1a0b9c8d', 1, 40.7210, -74.0030, 'E'),
  ('cmf0abc101', '5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d', 0, 40.7128, -74.0060, 'Start'),
  ('cmf0abc102', '5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d', 1, 40.7138, -74.0070, 'Mid'),
  ('cmf0abc103', '5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d', 2, 40.7150, -74.0055, 'End')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "duties" ("id", "routeId", "unitId", "startAt", "endAt")
VALUES
  ('a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d', '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed', '2026-08-23T06:00:00.000Z', '2026-08-23T14:00:00.000Z')
ON CONFLICT ("id") DO NOTHING;
