import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { DutiesService } from '../duties/duties.service';
import { GqlCreateDutyInput, GqlUpdateDutyInput } from './gql.inputs';
import { GqlConflictPair, GqlDuty } from './gql.types';

@Resolver(() => GqlDuty)
export class DutiesResolver {
  constructor(private readonly dutiesService: DutiesService) {}

  @Query(() => [GqlDuty], { name: 'duties' })
  duties(
    @Args('routeId', { nullable: true }) routeId?: string,
    @Args('unitId', { nullable: true }) unitId?: string,
  ) {
    return this.dutiesService.findAll({
      ...(routeId ? { routeId } : {}),
      ...(unitId ? { unitId } : {}),
    });
  }

  @Query(() => [GqlConflictPair], { name: 'conflicts' })
  conflicts() {
    return this.dutiesService.findConflicts();
  }

  @Mutation(() => GqlDuty)
  createDuty(@Args('input', { type: () => GqlCreateDutyInput }) input: GqlCreateDutyInput) {
    return this.dutiesService.create(input);
  }

  @Mutation(() => GqlDuty)
  updateDuty(
    @Args('id') id: string,
    @Args('input', { type: () => GqlUpdateDutyInput }) input: GqlUpdateDutyInput,
  ) {
    const dto: Record<string, unknown> = {};
    if (input.routeId !== undefined) dto.routeId = input.routeId;
    if (input.unitId !== undefined) dto.unitId = input.unitId;
    if (input.startAt !== undefined) dto.startAt = input.startAt;
    if (input.endAt !== undefined) dto.endAt = input.endAt;
    return this.dutiesService.update(id, dto);
  }

  @Mutation(() => Boolean)
  async deleteDuty(@Args('id') id: string): Promise<boolean> {
    await this.dutiesService.remove(id);
    return true;
  }
}
