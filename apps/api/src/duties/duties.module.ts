import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { DutiesController } from './duties.controller';
import { DutiesService } from './duties.service';

@Module({
  imports: [PrismaModule],
  controllers: [DutiesController],
  providers: [DutiesService],
  exports: [DutiesService],
})
export class DutiesModule {}
