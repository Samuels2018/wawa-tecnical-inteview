import { Injectable, NotFoundException } from '@nestjs/common';
import { Route } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRouteDto } from './dto/create-route.dto';
import { UpdateRouteDto } from './dto/update-route.dto';

const ROUTE_LIST_INCLUDE = {
  points: { orderBy: { position: 'asc' as const } },
  _count: { select: { duties: true as const } },
};

@Injectable()
export class RoutesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateRouteDto): Promise<Route> {
    const created = await this.prisma.$transaction(async (tx) => {
      const route = await tx.route.create({ data: { name: dto.name ?? null } });
      // Array order is the source of truth for `position`.
      await tx.routePoint.createMany({
        data: dto.points.map((point, position) => ({
          routeId: route.id,
          position,
          lat: point.lat,
          lng: point.lng,
          name: point.name ?? null,
        })),
      });
      return route;
    });
    return this.findOne(created.id);
  }

  findAll() {
    return this.prisma.route.findMany({
      orderBy: { createdAt: 'desc' },
      include: ROUTE_LIST_INCLUDE,
    });
  }

  async findOne(id: string) {
    const route = await this.prisma.route.findUnique({
      where: { id },
      include: {
        points: { orderBy: { position: 'asc' } },
        duties: {
          orderBy: { startAt: 'asc' },
          include: { unit: { select: { code: true, label: true } } },
        },
        _count: { select: { duties: true } },
      },
    });
    if (!route) throw new NotFoundException(`Route ${id} not found`);
    return route;
  }

  async update(id: string, dto: UpdateRouteDto) {
    await this.ensureExists(id);
    await this.prisma.$transaction(async (tx) => {
      if (dto.name !== undefined) {
        await tx.route.update({ where: { id }, data: { name: dto.name } });
      }
      if (dto.points !== undefined) {
        // Points are replaced wholesale; the client sends the full ordered list.
        await tx.routePoint.deleteMany({ where: { routeId: id } });
        await tx.routePoint.createMany({
          data: dto.points.map((point, position) => ({
            routeId: id,
            position,
            lat: point.lat,
            lng: point.lng,
            name: point.name ?? null,
          })),
        });
      }
    });
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.route.delete({ where: { id } }); // cascades to points and duties
  }

  private async ensureExists(id: string): Promise<void> {
    const found = await this.prisma.route.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!found) throw new NotFoundException(`Route ${id} not found`);
  }
}
