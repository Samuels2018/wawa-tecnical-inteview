import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DutiesService } from './duties.service';

describe('DutiesService (overlap integrity)', () => {
  const routeId = '33333333-3333-4333-8333-333333333333';
  const unitA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  const existingDuty = {
    id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    unitId: unitA,
    startAt: new Date('2026-01-01T08:00:00.000Z'),
    endAt: new Date('2026-01-01T10:00:00.000Z'),
  };

  const buildPrisma = () => ({
    duty: {
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'new-duty' }),
      update: jest.fn().mockResolvedValue({ id: 'updated' }),
      delete: jest.fn().mockResolvedValue({ id: 'deleted' }),
    },
    route: {
      findUnique: jest.fn().mockResolvedValue({ id: routeId }),
      create: jest.fn().mockResolvedValue({ id: routeId }),
    },
    unit: {
      findUnique: jest.fn().mockResolvedValue({ id: unitA }),
      create: jest.fn().mockResolvedValue({ id: unitA }),
    },
  });

  describe('create', () => {
    it('assigns when there is no conflict, querying half-open overlap', async () => {
      const prisma = buildPrisma();
      const service = new DutiesService(prisma as unknown as PrismaService);

      await service.create({
        routeId,
        unitId: unitA,
        startAt: '2026-01-01T08:00Z',
        endAt: '2026-01-01T09:00Z',
      });

      expect(prisma.duty.findFirst).toHaveBeenCalledWith({
        where: expect.objectContaining({
          unitId: unitA,
          startAt: { lt: new Date('2026-01-01T09:00:00.000Z') },
          endAt: { gt: new Date('2026-01-01T08:00:00.000Z') },
        }),
        orderBy: { startAt: 'asc' },
      });
      expect(prisma.duty.create).toHaveBeenCalledWith({
        data: {
          routeId,
          unitId: unitA,
          startAt: new Date('2026-01-01T08:00:00.000Z'),
          endAt: new Date('2026-01-01T09:00:00.000Z'),
        },
        include: expect.anything(),
      });
    });

    it.each([
      ['starts inside an existing duty', '2026-01-01T09:30Z', '2026-01-01T12:00Z'],
      ['ends exactly at the duty start but overlaps', '2026-01-01T06:00Z', '2026-01-01T08:30Z'],
      ['fully contains the existing duty', '2026-01-01T07:00Z', '2026-01-01T11:00Z'],
      ['is fully contained by the existing duty', '2026-01-01T08:30Z', '2026-01-01T09:30Z'],
    ])('rejects a window that is %s', async (_label, startAt, endAt) => {
      const prisma = buildPrisma();
      prisma.duty.findFirst.mockResolvedValue(existingDuty);
      const service = new DutiesService(prisma as unknown as PrismaService);

      await expect(service.create({ routeId, unitId: unitA, startAt, endAt })).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.duty.create).not.toHaveBeenCalled();
    });

    it('allows touching windows [08:00,10:00) then [10:00,12:00)', async () => {
      const prisma = buildPrisma(); // findFirst → null: touching windows never match the predicate
      const service = new DutiesService(prisma as unknown as PrismaService);

      await expect(
        service.create({
          routeId,
          unitId: unitA,
          startAt: '2026-01-01T10:00Z',
          endAt: '2026-01-01T12:00Z',
        }),
      ).resolves.toBeDefined();
    });

    it('falls back to 409 when the DB exclusion constraint rejects a lost race', async () => {
      const prisma = buildPrisma();
      prisma.duty.create.mockRejectedValue(
        Object.assign(new Error('query failed'), {
          code: 'P2004',
          meta: {
            database_error: 'conflicting key value violates exclusion constraint "no_unit_overlap"',
          },
        }),
      );
      const service = new DutiesService(prisma as unknown as PrismaService);

      await expect(
        service.create({
          routeId,
          unitId: unitA,
          startAt: '2026-01-01T08:00Z',
          endAt: '2026-01-01T09:00Z',
        }),
      ).rejects.toThrow(/concurrent request/i);
      // The application-level check ran and found nothing; only the DB caught it.
      expect(prisma.duty.findFirst).toHaveBeenCalled();
    });

    it('rethrows unrelated database errors untouched', async () => {
      const prisma = buildPrisma();
      const boom = new Prisma.PrismaClientKnownRequestError('nope', {
        code: 'P2002',
        clientVersion: 'test',
      });
      prisma.duty.create.mockRejectedValue(boom);
      const service = new DutiesService(prisma as unknown as PrismaService);

      await expect(
        service.create({
          routeId,
          unitId: unitA,
          startAt: '2026-01-01T08:00Z',
          endAt: '2026-01-01T09:00Z',
        }),
      ).rejects.toBe(boom);
    });
  });

  describe('update', () => {
    const currentDutyId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

    it('merges partial input over the current duty and excludes itself from the check', async () => {
      const prisma = buildPrisma();
      prisma.duty.findUnique.mockResolvedValue({
        ...existingDuty,
        id: currentDutyId,
        endAt: new Date('2026-01-01T11:00:00.000Z'),
      });
      const service = new DutiesService(prisma as unknown as PrismaService);

      await service.update(currentDutyId, { endAt: '2026-01-01T11:30Z' });

      // Only endAt changed; unit/route/start come from the stored duty.
      expect(prisma.duty.findFirst).toHaveBeenCalledWith({
        where: expect.objectContaining({
          unitId: unitA,
          id: { not: currentDutyId },
          startAt: { lt: new Date('2026-01-01T11:30:00.000Z') },
          endAt: { gt: new Date('2026-01-01T08:00:00.000Z') },
        }),
        orderBy: { startAt: 'asc' },
      });
      expect(prisma.duty.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: currentDutyId },
          data: expect.objectContaining({
            startAt: new Date('2026-01-01T08:00:00.000Z'),
            endAt: new Date('2026-01-01T11:30:00.000Z'),
          }),
        }),
      );
    });

    it('rejects when the merged window hits another duty of the same unit', async () => {
      const prisma = buildPrisma();
      prisma.duty.findUnique.mockResolvedValue({ ...existingDuty, id: currentDutyId });
      prisma.duty.findFirst.mockResolvedValue(existingDuty);
      const service = new DutiesService(prisma as unknown as PrismaService);

      await expect(service.update(currentDutyId, { startAt: '2026-01-01T09:00Z' })).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.duty.update).not.toHaveBeenCalled();
    });

    it('throws NotFound for unknown ids', async () => {
      const prisma = buildPrisma();
      const service = new DutiesService(prisma as unknown as PrismaService);

      await expect(service.update(currentDutyId, {})).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes and maps missing records to NotFound', async () => {
      const prisma = buildPrisma();
      const service = new DutiesService(prisma as unknown as PrismaService);

      await expect(service.remove('x-id')).resolves.toBeUndefined();

      prisma.duty.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('gone', { code: 'P2025', clientVersion: 'test' }),
      );
      await expect(service.remove('x-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findConflicts', () => {
    it('returns overlapping pairs per unit via the pure scanner', async () => {
      const prisma = buildPrisma();
      const unitB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
      prisma.duty.findMany.mockResolvedValue([
        {
          id: 'a1',
          unitId: unitA,
          startAt: new Date('2026-01-01T08:00Z'),
          endAt: new Date('2026-01-01T10:00Z'),
        },
        {
          id: 'b1',
          unitId: unitB,
          startAt: new Date('2026-01-01T08:00Z'),
          endAt: new Date('2026-01-01T10:00Z'),
        },
        {
          id: 'a2',
          unitId: unitA,
          startAt: new Date('2026-01-01T09:00Z'),
          endAt: new Date('2026-01-01T11:00Z'),
        },
      ]);
      const service = new DutiesService(prisma as unknown as PrismaService);

      const conflicts = await service.findConflicts();

      expect(conflicts).toHaveLength(1);
      expect(conflicts[0]).toMatchObject({ unitId: unitA, a: { id: 'a1' }, b: { id: 'a2' } });
    });
  });
});
