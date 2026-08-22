import { NotFoundException } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { UnitsService } from '../units/units.service';
import { GqlCreateUnitInput, GqlUpdateUnitInput } from './gql.inputs';
import { GqlUnit } from './gql.types';

@Resolver(() => GqlUnit)
export class UnitsResolver {
  constructor(private readonly unitsService: UnitsService) {}

  @Query(() => [GqlUnit], { name: 'units' })
  units() {
    return this.unitsService.findAll();
  }

  @Query(() => GqlUnit, { name: 'unit', nullable: true })
  async unit(@Args('id') id: string) {
    try {
      return await this.unitsService.findOne(id);
    } catch (err) {
      if (err instanceof NotFoundException) return null;
      throw err;
    }
  }

  @Mutation(() => GqlUnit)
  createUnit(@Args('input', { type: () => GqlCreateUnitInput }) input: GqlCreateUnitInput) {
    return this.unitsService.create({
      code: input.code,
      ...(input.label === undefined ? {} : { label: input.label }),
    });
  }

  @Mutation(() => GqlUnit)
  updateUnit(
    @Args('id') id: string,
    @Args('input', { type: () => GqlUpdateUnitInput }) input: GqlUpdateUnitInput,
  ) {
    const dto: Record<string, unknown> = {};
    if (input.code !== undefined) dto.code = input.code;
    if (input.label !== undefined) dto.label = input.label;
    return this.unitsService.update(id, dto);
  }

  @Mutation(() => Boolean)
  async deleteUnit(@Args('id') id: string): Promise<boolean> {
    await this.unitsService.remove(id);
    return true;
  }
}
