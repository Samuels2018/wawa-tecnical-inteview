import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UnitsService } from './units.service';

describe('UnitsService', () => {
  const unitId = '22222222-2222-4222-8222-222222222222';

  const buildPrisma = () => ({
    unit: {
      upsert: jest.fn().mockResolvedValue({ id: unitId, code: 'UN-101' }),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
      update: jest.fn().mockResolvedValue({ id: unitId }),
      delete: jest.fn().mockResolvedValue({ id: unitId }),
    },
  });

  it('creates a unit idempotently by code via upsert', async () => {
    const prisma = buildPrisma();
    const service = new UnitsService(prisma as unknown as PrismaService);

    const created = await service.create({ code: 'UN-101', label: 'Mercedes 915' });

    expect(prisma.unit.upsert).toHaveBeenCalledWith({
      where: { code: 'UN-101' },
      create: { code: 'UN-101', label: 'Mercedes 915' },
      update: { label: 'Mercedes 915' },
    });
    expect(created).toMatchObject({ id: unitId, code: 'UN-101' });
  });

  it('lists units ordered by code with duty counts', async () => {
    const prisma = buildPrisma();
    const service = new UnitsService(prisma as unknown as PrismaService);

    await service.findAll();

    expect(prisma.unit.findMany).toHaveBeenCalledWith({
      orderBy: { code: 'asc' },
      include: { _count: { select: { duties: true } } },
    });
  });

  describe('findOne', () => {
    it('throws NotFound for unknown ids', async () => {
      const prisma = buildPrisma();
      prisma.unit.findUnique.mockResolvedValue(null);
      const service = new UnitsService(prisma as unknown as PrismaService);

      await expect(service.findOne(unitId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('maps the FK restrict error (P2003) to a clear conflict', async () => {
      const prisma = buildPrisma();
      prisma.unit.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('fk', { code: 'P2003', clientVersion: 'test' }),
      );
      const service = new UnitsService(prisma as unknown as PrismaService);

      await expect(service.remove(unitId)).rejects.toThrow(ConflictException);
      await expect(service.remove(unitId)).rejects.toThrow(/assigned duties/);
    });

    it('deletes units without duties', async () => {
      const prisma = buildPrisma();
      const service = new UnitsService(prisma as unknown as PrismaService);

      await expect(service.remove(unitId)).resolves.toBeUndefined();
      expect(prisma.unit.delete).toHaveBeenCalledWith({ where: { id: unitId } });
    });
  });

  describe('update', () => {
    it('throws NotFound when the unit does not exist', async () => {
      const prisma = buildPrisma();
      prisma.unit.findUnique.mockResolvedValue(null);
      const service = new UnitsService(prisma as unknown as PrismaService);

      await expect(service.update(unitId, { code: 'X-1' })).rejects.toThrow(NotFoundException);
    });
  });
});
