# Transport Planner API - REST Endpoints

Base URL: `http://localhost:3000`

All timestamps are ISO-8601 strings. All identifiers are UUID v4.

If you want deterministic example IDs in this document, seed the API database:
```bash
docker exec -i transport-api npx prisma db execute --schema /app/apps/api/prisma/schema.prisma --stdin < apps/api/prisma/seed-endpoints.sql
```

## Health

### GET /health
Returns service and database connectivity status.

**Response structure**
```json
{
  "status": "ok",
  "db": "up"
}
```

**Sample cURL**
```bash
curl -X GET "http://localhost:3000/health"
```

## Units

A unit represents a vehicle that can be assigned to duties.

### GET /units
List all units. This endpoint can return an empty list.

**Response structure**
```json
[]
```

**Sample cURL**
```bash
curl -X GET "http://localhost:3000/units"
```

### POST /units
Create a new unit.

**Request body**
```json
{
  "code": "UN-303",
  "label": "Iveco 170E"
}
```

**Response structure**
```json
{
  "id": "4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11",
  "code": "UN-303",
  "label": "Iveco 170E",
  "createdAt": "2026-08-22T08:05:00.000Z"
}
```

**Sample cURL**
```bash
curl -X POST "http://localhost:3000/units" \
  -H "Content-Type: application/json" \
  -d '{"code":"UN-303","label":"Iveco 170E"}'
```

### GET /units/:id
Retrieve a single unit by its UUID.

**Path parameters**
| Name | Type | Example |
|------|------|---------|
| id | UUID | `4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11` |

**Response structure**
```json
{
  "id": "4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11",
  "code": "UN-303",
  "label": "Iveco 170E",
  "createdAt": "2026-08-22T08:05:00.000Z"
}
```

**Sample cURL**
```bash
curl -X GET "http://localhost:3000/units/4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11"
```

### PATCH /units/:id
Update an existing unit.

**Path parameters**
| Name | Type | Example |
|------|------|---------|
| id | UUID | `4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11` |

**Request body**
```json
{
  "label": "Iveco 170E (north)"
}
```

**Response structure**
```json
{
  "id": "4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11",
  "code": "UN-303",
  "label": "Iveco 170E (north)",
  "createdAt": "2026-08-22T08:05:00.000Z"
}
```

**Sample cURL**
```bash
curl -X PATCH "http://localhost:3000/units/4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11" \
  -H "Content-Type: application/json" \
  -d '{"label":"Iveco 170E (north)"}'
```

### DELETE /units/:id
Remove a unit from the system.

**Path parameters**
| Name | Type | Example |
|------|------|---------|
| id | UUID | `4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11` |

**Response status**
`200 OK`

**Sample cURL**
```bash
curl -i -X DELETE "http://localhost:3000/units/4f2a9c10-2d3e-4b5a-8c1f-6e7d8a9b0c11"
```

---

## Routes

A route is an ordered sequence of geographic points.

### GET /routes
List all routes. This endpoint can return an empty list.

**Response structure**
```json
[]
```

**Sample cURL**
```bash
curl -X GET "http://localhost:3000/routes"
```

### POST /routes
Create a new route with at least two geographic points.

**Request body**
```json
{
  "name": "Riverside Patrol",
  "points": [
    { "lat": 40.7128, "lng": -74.0060 },
    { "lat": 40.7138, "lng": -74.0070 },
    { "lat": 40.7150, "lng": -74.0055 }
  ]
}
```

**Response structure**
```json
{
  "id": "5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d",
  "name": "Riverside Patrol",
  "points": [
    { "lat": 40.7128, "lng": -74.0060 },
    { "lat": 40.7138, "lng": -74.0070 },
    { "lat": 40.7150, "lng": -74.0055 }
  ],
  "createdAt": "2026-08-22T07:30:00.000Z",
  "updatedAt": "2026-08-22T07:30:00.000Z"
}
```

**Sample cURL**
```bash
curl -X POST "http://localhost:3000/routes" \
  -H "Content-Type: application/json" \
  -d '{"name":"Riverside Patrol","points":[{"lat":40.7128,"lng":-74.0060},{"lat":40.7138,"lng":-74.0070},{"lat":40.7150,"lng":-74.0055}]}'
```

### GET /routes/:id
Retrieve a full route including its points.

**Path parameters**
| Name | Type | Example |
|------|------|---------|
| id | UUID | `5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d` |

**Response structure**
```json
{
  "id": "5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d",
  "name": "Riverside Patrol",
  "points": [
    { "lat": 40.7128, "lng": -74.0060 },
    { "lat": 40.7138, "lng": -74.0070 },
    { "lat": 40.7150, "lng": -74.0055 }
  ],
  "createdAt": "2026-08-22T07:30:00.000Z",
  "updatedAt": "2026-08-22T07:30:00.000Z"
}
```

**Sample cURL**
```bash
curl -X GET "http://localhost:3000/routes/5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d"
```

### PATCH /routes/:id
Update route name or points.

**Path parameters**
| Name | Type | Example |
|------|------|---------|
| id | UUID | `5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d` |

**Request body**
```json
{
  "name": "Riverside Extended",
  "points": [
    { "lat": 40.7128, "lng": -74.0060 },
    { "lat": 40.7145, "lng": -74.0080 },
    { "lat": 40.7160, "lng": -74.0040 },
    { "lat": 40.7150, "lng": -74.0030 }
  ]
}
```

**Response structure**
```json
{
  "id": "5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d",
  "name": "Riverside Extended",
  "points": [
    { "lat": 40.7128, "lng": -74.0060 },
    { "lat": 40.7145, "lng": -74.0080 },
    { "lat": 40.7160, "lng": -74.0040 },
    { "lat": 40.7150, "lng": -74.0030 }
  ],
  "createdAt": "2026-08-22T07:30:00.000Z",
  "updatedAt": "2026-08-22T08:45:00.000Z"
}
```

**Sample cURL**
```bash
curl -X PATCH "http://localhost:3000/routes/5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d" \
  -H "Content-Type: application/json" \
  -d '{"name":"Riverside Extended","points":[{"lat":40.7128,"lng":-74.0060},{"lat":40.7145,"lng":-74.0080},{"lat":40.7160,"lng":-74.0040},{"lat":40.7150,"lng":-74.0030}]}'
```

### DELETE /routes/:id
Delete a route.

**Path parameters**
| Name | Type | Example |
|------|------|---------|
| id | UUID | `5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d` |

**Response status**
`200 OK`

**Sample cURL**
```bash
curl -i -X DELETE "http://localhost:3000/routes/5a6b7c8d-9e0f-1a2b-3c4d-5e6f7a8b9c0d"
```

## Duties

A duty assigns one unit to one route over a time window.

### GET /duties
List duties, optionally filtered by route and/or unit. This endpoint can return an empty list.

**Query parameters**
| Name | Type | Example |
|------|------|---------|
| routeId | UUID | `9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d` |
| unitId | UUID | `1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed` |

**Response structure**
```json
[]
```

**Sample cURL**
```bash
curl -X GET "http://localhost:3000/duties?unitId=1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed"
```

### GET /duties/conflicts
List pairs of overlapping duties for the same unit.

**Response structure**
```json
[]
```

**Sample cURL**
```bash
curl -X GET "http://localhost:3000/duties/conflicts"
```

### POST /duties
Create a duty. Overlapping windows for the same unit are rejected.

**Request body**
```json
{
  "unitId": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  "routeId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "startAt": "2026-08-23T15:00:00.000Z",
  "endAt": "2026-08-23T17:00:00.000Z"
}
```

**Response structure**
```json
{
  "id": "d7e8f9a0-b1c2-4d3e-8f9a-0b1c2d3e4f5a",
  "unitId": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  "routeId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "startAt": "2026-08-23T15:00:00.000Z",
  "endAt": "2026-08-23T17:00:00.000Z",
  "route": { "name": "Harbor Loop" },
  "unit": { "code": "UN-101", "label": "Mercedes 915 - door 2" }
}
```

**Sample cURL**
```bash
curl -X POST "http://localhost:3000/duties" \
  -H "Content-Type: application/json" \
  -d '{"unitId":"1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed","routeId":"9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d","startAt":"2026-08-23T15:00:00.000Z","endAt":"2026-08-23T17:00:00.000Z"}'
```

### PATCH /duties/:id
Update route/unit and/or time window.

**Path parameters**
| Name | Type | Example |
|------|------|---------|
| id | UUID | `a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d` |

**Request body**
```json
{
  "endAt": "2026-08-23T15:30:00.000Z"
}
```

**Response structure**
```json
{
  "id": "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
  "unitId": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  "routeId": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "startAt": "2026-08-23T06:00:00.000Z",
  "endAt": "2026-08-23T15:30:00.000Z",
  "route": { "name": "Harbor Loop" },
  "unit": { "code": "UN-101", "label": "Mercedes 915 - door 2" }
}
```

**Sample cURL**
```bash
curl -X PATCH "http://localhost:3000/duties/a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" \
  -H "Content-Type: application/json" \
  -d '{"endAt":"2026-08-23T15:30:00.000Z"}'
```

### DELETE /duties/:id
Remove a duty.

**Path parameters**
| Name | Type | Example |
|------|------|---------|
| id | UUID | `a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d` |

**Response status**
`200 OK`

**Sample cURL**
```bash
curl -i -X DELETE "http://localhost:3000/duties/a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d"
```