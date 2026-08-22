import { ApolloDriver, type ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { GraphQLModule } from '@nestjs/graphql';
import { DutiesModule } from './duties/duties.module';
import { GqlModule } from './graphql/gql.module';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { RoutesModule } from './routes/routes.module';
import { UnitsModule } from './units/units.module';

@Module({
  imports: [
    PrismaModule,
    HealthModule,
    RoutesModule,
    UnitsModule,
    DutiesModule,
    // Code-first schema served at /graphql; resolvers delegate to the same
    // services the REST controllers use, so every business rule applies once.
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: true,
    }),
    GqlModule,
  ],
})
export class AppModule {}
