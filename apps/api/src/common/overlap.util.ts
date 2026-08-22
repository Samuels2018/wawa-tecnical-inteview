import { BadRequestException } from '@nestjs/common';

/**
 * Pure domain logic for duty time windows. Kept framework-light (only the
 * BadRequestException mapping) so it is trivially unit-testable.
 *
 * Windows are HALF-OPEN: [startAt, endAt). A duty ending at 10:00 does not
 * conflict with one starting at 10:00 — this mirrors the `tstzrange` bounds
 * used by the `no_unit_overlap` exclusion constraint in PostgreSQL.
 */

export interface DutyWindow {
  id: string;
  unitId: string;
  startAt: Date;
  endAt: Date;
}

/** [aStart, aEnd) ∩ [bStart, bEnd) ≠ ∅ */
export function windowsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

/**
 * Finds all conflicting duty pairs per unit. Duties are grouped by unit and
 * scanned pairwise; within a unit duties are sorted by start so the inner loop
 * can stop as soon as starts exceed the current window.
 */
export function findOverlappingPairs<T extends DutyWindow>(
  duties: readonly T[],
): Array<{ unitId: string; a: T; b: T }> {
  const byUnit = new Map<string, T[]>();
  for (const duty of duties) {
    const list = byUnit.get(duty.unitId);
    if (list) list.push(duty);
    else byUnit.set(duty.unitId, [duty]);
  }

  const pairs: Array<{ unitId: string; a: T; b: T }> = [];
  for (const [unitId, list] of byUnit) {
    list.sort((x, y) => x.startAt.getTime() - y.startAt.getTime());
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length && list[j].startAt < list[i].endAt; j += 1) {
        if (windowsOverlap(list[i].startAt, list[i].endAt, list[j].startAt, list[j].endAt)) {
          pairs.push({ unitId, a: list[i], b: list[j] });
        }
      }
    }
  }
  return pairs;
}

/** Parses and validates an explicit, positive-length window. */
export function parseWindow(startRaw: string, endRaw: string): { startAt: Date; endAt: Date } {
  const startAt = new Date(startRaw);
  const endAt = new Date(endRaw);
  if (Number.isNaN(startAt.getTime())) {
    throw new BadRequestException('startAt is not a valid date');
  }
  if (Number.isNaN(endAt.getTime())) {
    throw new BadRequestException('endAt is not a valid date');
  }
  if (endAt.getTime() <= startAt.getTime()) {
    throw new BadRequestException('endAt must be strictly after startAt');
  }
  return { startAt, endAt };
}

/**
 * Detects whether a Prisma error was caused by the `no_unit_overlap`
 * exclusion constraint (PostgreSQL SQLSTATE 23P01). Prisma surfaces it as
 * P2004/P2010 or as PrismaClientUnknownRequestError depending on version and
 * query kind; the only stable signal is the SQLSTATE/constraint name in the
 * message or metadata, so we match on those.
 */
export function isDbOverlapViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;

  let meta = '';
  try {
    meta = JSON.stringify((err as { meta?: unknown }).meta ?? {});
  } catch (serializationError) {
    const reason =
      serializationError instanceof Error ? serializationError.message : 'unknown error';
    meta = `[meta_unserializable: ${reason}]`;
  }
  const message = (err as { message?: string }).message ?? '';
  const name = (err as { name?: string }).name ?? '';
  return /23P01|no_unit_overlap/i.test(`${name} ${message} ${meta}`);
}

export function overlapConflictMessage(conflict: DutyWindow): string {
  return (
    `Unit already has duty ${conflict.id} assigned between ` +
    `${conflict.startAt.toISOString()} and ${conflict.endAt.toISOString()} ` +
    '(windows are half-open: [start, end)).'
  );
}
