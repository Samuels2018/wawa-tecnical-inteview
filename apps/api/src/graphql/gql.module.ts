import { Module } from '@nestjs/common';
import { DutiesModule } from '../duties/duties.module';
import { RoutesModule } from '../routes/routes.module';
import { UnitsModule } from '../units/units.module';
import { DutiesResolver } from './duties.resolver';
import { RoutesResolver } from './routes.resolver';
import { UnitsResolver } from './units.resolver';

@Module({
  imports: [RoutesModule, UnitsModule, DutiesModule],
  providers: [RoutesResolver, UnitsResolver, DutiesResolver],
})
export class GqlModule {}
