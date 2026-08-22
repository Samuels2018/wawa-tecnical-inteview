import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UpdateUnitDto } from './dto/update-unit.dto';

@Injectable()
export class UnitsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateUnitDto) {
    // Duplicate `code` surfaces as P2002 → 409 via AllExceptionsFilter.
    return this.prisma.unit.create({ data: dto });
  }

  findAll() {
    return this.prisma.unit.findMany({
      orderBy: { code: 'asc' },
      include: { _count: { select: { duties: true } } },
    });
  }

  async findOne(id: string) {
    const unit = await this.prisma.unit.findUnique({ where: { id } });
    if (!unit) throw new NotFoundException(`Unit ${id} not found`);
    return unit;
  }

  async update(id: string, dto: UpdateUnitDto) {
    await this.ensureExists(id);
    return this.prisma.unit.update({ where: { id }, data: dto });
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.unit.delete({ where: { id } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        // FK restrict: the unit still has duties assigned.
        throw new ConflictException('Cannot delete a unit that has assigned duties.');
      }
      throw err;
    }
  }

  private async ensureExists(id: string): Promise<void> {
    const found = await this.prisma.unit.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw new NotFoundException(`Unit ${id} not found`);
  }
}
