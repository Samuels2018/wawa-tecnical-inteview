import { NotFoundException } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { CreateRouteDto } from '../routes/dto/create-route.dto';
import { UpdateRouteDto } from '../routes/dto/update-route.dto';
import { RoutesService } from '../routes/routes.service';
import { GqlCreateRouteInput, GqlUpdateRouteInput } from './gql.inputs';
import { GqlRoute } from './gql.types';

/** Thin delegation layer: all rules live in the services (single source of truth). */
@Resolver(() => GqlRoute)
export class RoutesResolver {
  constructor(private readonly routesService: RoutesService) {}

  @Query(() => [GqlRoute], { name: 'routes' })
  routes() {
    return this.routesService.findAll();
  }

  @Query(() => GqlRoute, { name: 'route', nullable: true })
  async route(@Args('id') id: string) {
    // GraphQL prefers null over transport-level errors for missing nodes.
    try {
      return await this.routesService.findOne(id);
    } catch (err) {
      if (err instanceof NotFoundException) return null;
      throw err;
    }
  }

  @Mutation(() => GqlRoute)
  createRoute(@Args('input', { type: () => GqlCreateRouteInput }) input: GqlCreateRouteInput) {
    const dto = new CreateRouteDto();
    if (input.name !== undefined) dto.name = input.name;
    dto.points = input.points.map((p) => ({
      lat: p.lat,
      lng: p.lng,
      ...(p.name ? { name: p.name } : {}),
    }));
    return this.routesService.create(dto);
  }

  @Mutation(() => GqlRoute)
  updateRoute(
    @Args('id') id: string,
    @Args('input', { type: () => GqlUpdateRouteInput }) input: GqlUpdateRouteInput,
  ) {
    const dto = new UpdateRouteDto();
    if (input.name !== undefined) dto.name = input.name;
    if (input.points !== undefined) {
      dto.points = input.points.map((p) => ({
        lat: p.lat,
        lng: p.lng,
        ...(p.name ? { name: p.name } : {}),
      }));
    }
    return this.routesService.update(id, dto);
  }

  @Mutation(() => Boolean)
  async deleteRoute(@Args('id') id: string): Promise<boolean> {
    await this.routesService.remove(id);
    return true;
  }
}
