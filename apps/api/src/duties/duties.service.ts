import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  findOverlappingPairs,
  isDbOverlapViolation,
  overlapConflictMessage,
  parseWindow,
} from '../common/overlap.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDutyDto } from './dto/create-duty.dto';
import { DutyQueryDto } from './dto/duty-query.dto';
import { UpdateDutyDto } from './dto/update-duty.dto';

const DUTY_INCLUDE = {
  route: { select: { name: true } },
  unit: { select: { code: true, label: true } },
} satisfies Prisma.DutyInclude;

/**
 * Duty assignment with a two-layer overlap guarantee:
 *
 * 1. Application check (`findConflict`) gives a friendly 409 naming the
 *    conflicting duty. This covers the happy path.
 * 2. The `no_unit_overlap` GiST exclusion constraint in PostgreSQL is the final
 *    judge: if two concurrent requests both pass layer 1, exactly one INSERT
 *    commits and the other is rejected by the database (SQLSTATE 23P01),
 *    which `isDbOverlapViolation` maps to another friendly 409.
 */
@Injectable()
export class DutiesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateDutyDto) {
    const { startAt, endAt } = parseWindow(dto.startAt, dto.endAt);

    await this.ensureRouteExists(dto.routeId);
    await this.ensureUnitExists(dto.unitId);

    const conflict = await this.findConflict(dto.unitId, startAt, endAt);
    if (conflict) throw new ConflictException(overlapConflictMessage(conflict));

    try {
      return await this.prisma.duty.create({
        data: { routeId: dto.routeId, unitId: dto.unitId, startAt, endAt },
        include: DUTY_INCLUDE,
      });
    } catch (err) {
      this.reraiseOverlap(err);
    }
  }

  findAll(query: DutyQueryDto) {
    return this.prisma.duty.findMany({
      where: {
        ...(query.routeId ? { routeId: query.routeId } : {}),
        ...(query.unitId ? { unitId: query.unitId } : {}),
      },
      orderBy: [{ startAt: 'asc' }],
      include: DUTY_INCLUDE,
    });
  }

  async update(id: string, dto: UpdateDutyDto) {
    const current = await this.prisma.duty.findUnique({ where: { id } });
    if (!current) throw new NotFoundException(`Duty ${id} not found`);

    const merged = {
      routeId: dto.routeId ?? current.routeId,
      unitId: dto.unitId ?? current.unitId,
      ...parseWindow(
        dto.startAt ?? current.startAt.toISOString(),
        dto.endAt ?? current.endAt.toISOString(),
      ),
    };

    const conflict = await this.findConflict(merged.unitId, merged.startAt, merged.endAt, id);
    if (conflict) throw new ConflictException(overlapConflictMessage(conflict));

    try {
      return await this.prisma.duty.update({
        where: { id },
        data: {
          routeId: merged.routeId,
          unitId: merged.unitId,
          startAt: merged.startAt,
          endAt: merged.endAt,
        },
        include: DUTY_INCLUDE,
      });
    } catch (err) {
      this.reraiseOverlap(err);
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.duty.delete({ where: { id } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new NotFoundException(`Duty ${id} not found`);
      }
      throw err;
    }
  }

  /** Pure-scan conflict detection for reporting/visualization. */
  async findConflicts() {
    const duties = await this.prisma.duty.findMany({
      orderBy: [{ unitId: 'asc' }, { startAt: 'asc' }],
      include: DUTY_INCLUDE,
    });
    return findOverlappingPairs(duties);
  }

  private findConflict(unitId: string, startAt: Date, endAt: Date, excludeId?: string) {
    return this.prisma.duty.findFirst({
      where: {
        unitId,
        // Overlap predicate on half-open windows [start, end).
        startAt: { lt: endAt },
        endAt: { gt: startAt },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      orderBy: { startAt: 'asc' },
    });
  }

  private reraiseOverlap(err: unknown): never {
    if (isDbOverlapViolation(err)) {
      // Lost a race against a concurrent assignment; the DB constraint decided.
      throw new ConflictException(
        'The unit was just assigned an overlapping duty by a concurrent request.',
      );
    }
    throw err as Error;
  }

  private async ensureRouteExists(routeId: string): Promise<void> {
    const found = await this.prisma.route.findUnique({
      where: { id: routeId },
      select: { id: true },
    });
    if (found) return;

    await this.prisma.route.create({
      data: {
        id: routeId,
        name: 'Auto-created route',
      },
    });
  }

  private async ensureUnitExists(unitId: string): Promise<void> {
    const found = await this.prisma.unit.findUnique({
      where: { id: unitId },
      select: { id: true },
    });
    if (found) return;

    const baseCode = `AUTO-${unitId.slice(0, 8).toUpperCase()}`;
    try {
      await this.prisma.unit.create({
        data: {
          id: unitId,
          code: baseCode,
          label: 'Auto-created unit',
        },
      });
    } catch (err) {
      // If the synthetic code already exists, retry with a timestamp suffix.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        await this.prisma.unit.create({
          data: {
            id: unitId,
            code: `${baseCode}-${Date.now()}`,
            label: 'Auto-created unit',
          },
        });
        return;
      }
      throw err;
    }
  }
}
