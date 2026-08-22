import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RoutesService } from './routes.service';

describe('RoutesService', () => {
  const routeId = '11111111-1111-4111-8111-111111111111';

  const buildPrisma = () => {
    const tx = {
      route: {
        create: jest.fn().mockResolvedValue({ id: routeId, name: null }),
        update: jest.fn(),
      },
      routePoint: {
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const prisma = {
      $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
      route: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        delete: jest.fn().mockResolvedValue({ id: routeId }),
      },
    };
    return { prisma, tx };
  };

  describe('create', () => {
    it('persists points with positions derived from array order', async () => {
      const { prisma, tx } = buildPrisma();
      prisma.route.findUnique.mockResolvedValue({ id: routeId, name: 'R', points: [], duties: [] });
      const service = new RoutesService(prisma as unknown as PrismaService);

      await service.create({
        name: 'Corridor A',
        points: [
          { lat: -34.6, lng: -58.38 },
          { lat: -34.61, lng: -58.39, name: 'Stop B' },
          { lat: -34.62, lng: -58.4 },
        ],
      });

      expect(tx.route.create).toHaveBeenCalledWith({ data: { name: 'Corridor A' } });
      expect(tx.routePoint.createMany).toHaveBeenCalledWith({
        data: [
          { routeId, position: 0, lat: -34.6, lng: -58.38, name: null },
          { routeId, position: 1, lat: -34.61, lng: -58.39, name: 'Stop B' },
          { routeId, position: 2, lat: -34.62, lng: -58.4, name: null },
        ],
      });
    });

    it('normalizes missing names to null', async () => {
      const { prisma, tx } = buildPrisma();
      prisma.route.findUnique.mockResolvedValue({ id: routeId });
      const service = new RoutesService(prisma as unknown as PrismaService);

      await service.create({
        points: [
          { lat: 1, lng: 1 },
          { lat: 2, lng: 2 },
        ],
      });

      const data = tx.routePoint.createMany.mock.calls[0]?.[0]?.data;
      expect(data[0].name).toBeNull();
    });
  });

  describe('findOne', () => {
    it('throws NotFound for unknown ids', async () => {
      const { prisma } = buildPrisma();
      prisma.route.findUnique.mockResolvedValue(null);
      const service = new RoutesService(prisma as unknown as PrismaService);

      await expect(service.findOne(routeId)).rejects.toThrow(NotFoundException);
    });

    it('returns the route with ordered points and duties when found', async () => {
      const { prisma } = buildPrisma();
      const found = { id: routeId, points: [{ position: 0 }], duties: [] };
      prisma.route.findUnique.mockResolvedValue(found);
      const service = new RoutesService(prisma as unknown as PrismaService);

      await expect(service.findOne(routeId)).resolves.toBe(found);
      expect(prisma.route.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: routeId } }),
      );
    });
  });

  describe('update', () => {
    it('replaces the whole point list and reindexes positions', async () => {
      const { prisma, tx } = buildPrisma();
      prisma.route.findUnique
        .mockResolvedValueOnce({ id: routeId }) // ensureExists
        .mockResolvedValueOnce({ id: routeId, points: [] }); // findOne after commit
      const service = new RoutesService(prisma as unknown as PrismaService);

      await service.update(routeId, {
        points: [
          { lat: 9, lng: 9 },
          { lat: 8, lng: 8 },
        ],
      });

      expect(tx.routePoint.deleteMany).toHaveBeenCalledWith({ where: { routeId } });
      expect(tx.routePoint.createMany).toHaveBeenCalledWith({
        data: [
          { routeId, position: 0, lat: 9, lng: 9, name: null },
          { routeId, position: 1, lat: 8, lng: 8, name: null },
        ],
      });
      expect(tx.route.update).not.toHaveBeenCalled();
    });

    it('updates only the name when points are omitted', async () => {
      const { prisma, tx } = buildPrisma();
      prisma.route.findUnique
        .mockResolvedValueOnce({ id: routeId })
        .mockResolvedValueOnce({ id: routeId });
      const service = new RoutesService(prisma as unknown as PrismaService);

      await service.update(routeId, { name: 'New name' });

      expect(tx.route.update).toHaveBeenCalledWith({
        where: { id: routeId },
        data: { name: 'New name' },
      });
      expect(tx.routePoint.deleteMany).not.toHaveBeenCalled();
    });

    it('throws NotFound when the route does not exist', async () => {
      const { prisma } = buildPrisma();
      prisma.route.findUnique.mockResolvedValue(null);
      const service = new RoutesService(prisma as unknown as PrismaService);

      await expect(service.update(routeId, { name: 'x' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('delegates to delete (cascade removes points and duties)', async () => {
      const { prisma } = buildPrisma();
      const service = new RoutesService(prisma as unknown as PrismaService);

      await expect(service.remove(routeId)).resolves.toBeUndefined();
      expect(prisma.route.delete).toHaveBeenCalledWith({ where: { id: routeId } });
    });
  });
});
