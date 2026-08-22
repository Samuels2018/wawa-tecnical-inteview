import {
  type DutyWindow,
  findOverlappingPairs,
  isDbOverlapViolation,
  overlapConflictMessage,
  parseWindow,
  windowsOverlap,
} from './overlap.util';

/** Normalizes short stamps ("2026-01-01T08:00Z") to full ISO before parsing. */
const fullIso = (iso: string): string => iso.replace(/T(\d{2}:\d{2})Z$/, 'T$1:00Z');

/** "HH:mm" → absolute instant on a fixed reference day (JS Date cannot parse bare times). */
const at = (time: string) => new Date(`2026-01-01T${time}:00Z`);

const duty = (id: string, unitId: string, start: string, end: string): DutyWindow => ({
  id,
  unitId,
  startAt: new Date(fullIso(start)),
  endAt: new Date(fullIso(end)),
});

describe('windowsOverlap (half-open [start, end))', () => {
  it('detects partial overlaps in both directions', () => {
    expect(windowsOverlap(at('10:00'), at('12:00'), at('11:00'), at('13:00'))).toBe(true);
    expect(windowsOverlap(at('11:00'), at('13:00'), at('10:00'), at('12:00'))).toBe(true);
  });

  it('detects containment and identical windows', () => {
    expect(windowsOverlap(at('10:00'), at('14:00'), at('11:00'), at('12:00'))).toBe(true);
    expect(windowsOverlap(at('10:00'), at('12:00'), at('10:00'), at('12:00'))).toBe(true);
  });

  it('allows touching windows: end of one equals start of the other', () => {
    expect(windowsOverlap(at('08:00'), at('10:00'), at('10:00'), at('12:00'))).toBe(false);
    expect(windowsOverlap(at('10:00'), at('12:00'), at('08:00'), at('10:00'))).toBe(false);
  });

  it('rejects disjoint windows', () => {
    expect(windowsOverlap(at('08:00'), at('09:00'), at('10:00'), at('11:00'))).toBe(false);
    expect(windowsOverlap(at('15:00'), at('16:00'), at('08:00'), at('09:00'))).toBe(false);
  });
});

describe('findOverlappingPairs', () => {
  it('returns no pairs for empty input', () => {
    expect(findOverlappingPairs([])).toEqual([]);
  });

  it('isolates conflicts per unit', () => {
    const pairs = findOverlappingPairs([
      duty('d1', 'u1', '2026-01-01T08:00Z', '2026-01-01T10:00Z'),
      duty('d2', 'u2', '2026-01-01T08:00Z', '2026-01-01T10:00Z'),
      duty('d3', 'u3', '2026-01-01T08:00Z', '2026-01-01T10:00Z'),
    ]);
    expect(pairs).toEqual([]);
  });

  it('reports a simple conflict with both duties and their unit', () => {
    const pairs = findOverlappingPairs([
      duty('a', 'u1', '2026-01-01T08:00Z', '2026-01-01T10:00Z'),
      duty('b', 'u1', '2026-01-01T09:00Z', '2026-01-01T11:00Z'),
      duty('c', 'u2', '2026-01-01T09:00Z', '2026-01-01T11:00Z'),
    ]);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ unitId: 'u1', a: { id: 'a' }, b: { id: 'b' } });
  });

  it('reports each conflicting pair once in a chain of three', () => {
    const pairs = findOverlappingPairs([
      duty('x', 'u1', '2026-01-01T08:00Z', '2026-01-01T10:00Z'),
      duty('y', 'u1', '2026-01-01T09:00Z', '2026-01-01T11:00Z'),
      duty('z', 'u1', '2026-01-01T10:30Z', '2026-01-01T12:00Z'),
    ]);
    const ids = pairs.map((p) => [p.a.id, p.b.id].sort().join('+')).sort();
    expect(ids).toEqual(['x+y', 'y+z']);
  });

  it('ignores touching windows within the same unit', () => {
    const pairs = findOverlappingPairs([
      duty('first', 'u1', '2026-01-01T08:00Z', '2026-01-01T10:00Z'),
      duty('second', 'u1', '2026-01-01T10:00Z', '2026-01-01T12:00Z'),
    ]);
    expect(pairs).toEqual([]);
  });

  it('does not mutate the input array while sorting', () => {
    const a = duty('a', 'u1', '2026-01-01T10:00Z', '2026-01-01T12:00Z');
    const b = duty('b', 'u1', '2026-01-01T08:00Z', '2026-01-01T11:00Z');
    const input = [a, b];
    findOverlappingPairs(input);
    expect(input[0]?.id).toBe('a');
  });
});

describe('parseWindow', () => {
  it('accepts a valid explicit window', () => {
    const parsed = parseWindow('2026-01-01T08:00:00.000Z', '2026-01-01T09:00:00.000Z');
    expect(parsed.startAt.toISOString()).toBe('2026-01-01T08:00:00.000Z');
    expect(parsed.endAt.toISOString()).toBe('2026-01-01T09:00:00.000Z');
  });

  it('rejects invalid dates', () => {
    expect(() => parseWindow('not-a-date', '2026-01-01T09:00Z')).toThrow(/startAt/);
    expect(() => parseWindow('2026-01-01T08:00Z', 'nope')).toThrow(/endAt/);
  });

  it('requires end strictly after start', () => {
    expect(() => parseWindow('2026-01-01T08:00:00.000Z', '2026-01-01T08:00:00.000Z')).toThrow(
      /strictly after/,
    );
    expect(() => parseWindow('2026-01-01T09:00:00.000Z', '2026-01-01T08:00:00.000Z')).toThrow(
      /strictly after/,
    );
  });
});

describe('isDbOverlapViolation', () => {
  it('matches P2004/P2010 errors carrying SQLSTATE 23P01 or the constraint name', () => {
    expect(
      isDbOverlapViolation(
        Object.assign(new Error('db error'), {
          code: 'P2004',
          meta: {
            database_error:
              'error: conflicting key value violates exclusion constraint "no_unit_overlap"',
          },
        }),
      ),
    ).toBe(true);

    expect(
      isDbOverlapViolation(
        Object.assign(new Error('failed query: insert into "duties" (23P01)'), { code: 'P2010' }),
      ),
    ).toBe(true);

    // Real shape seen in production: PrismaClientUnknownRequestError has no
    // stable .code — only the SQLSTATE inside the rendered invocation text.
    expect(
      isDbOverlapViolation(
        Object.assign(new Error('Invalid prisma.duty.create() invocation'), {
          name: 'PrismaClientUnknownRequestError',
          message:
            'Invalid `prisma.duty.create()` invocation\n\nconflicting key value violates ' +
            'exclusion constraint "no_unit_overlap"',
        }),
      ),
    ).toBe(true);
  });

  it('ignores unrelated prisma codes and plain errors', () => {
    expect(isDbOverlapViolation(Object.assign(new Error('dup'), { code: 'P2002' }))).toBe(false);
    expect(isDbOverlapViolation(Object.assign(new Error('boom'), { code: 'P2004' }))).toBe(false);
    expect(isDbOverlapViolation(new Error('plain'))).toBe(false);
    expect(isDbOverlapViolation(null)).toBe(false);
    expect(isDbOverlapViolation('string error')).toBe(false);
  });
});

describe('overlapConflictMessage', () => {
  it('names the conflicting duty and its window', () => {
    const message = overlapConflictMessage(
      duty('abc', 'u1', '2026-01-01T08:00Z', '2026-01-01T09:00Z'),
    );
    expect(message).toContain('abc');
    expect(message).toContain('2026-01-01T08:00:00.000Z');
    expect(message).toContain('2026-01-01T09:00:00.000Z');
  });
});
