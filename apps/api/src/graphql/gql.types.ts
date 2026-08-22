import { Field, ID, ObjectType } from '@nestjs/graphql';

@ObjectType('RoutePoint')
export class GqlPoint {
  @Field(() => ID)
  id!: string;

  /** Explicit order within the route (0-based). */
  @Field()
  position!: number;

  @Field()
  lat!: number;

  @Field()
  lng!: number;

  @Field({ nullable: true })
  name?: string | null;
}

@ObjectType('Unit')
export class GqlUnit {
  @Field(() => ID)
  id!: string;

  @Field()
  code!: string;

  @Field({ nullable: true })
  label?: string | null;
}

@ObjectType('UnitSummary')
export class GqlUnitSummary {
  @Field()
  code!: string;

  @Field({ nullable: true })
  label?: string | null;
}

@ObjectType('Duty')
export class GqlDuty {
  @Field(() => ID)
  id!: string;

  @Field(() => ID)
  routeId!: string;

  @Field(() => ID)
  unitId!: string;

  /** Serialized as an ISO instant by the built-in DateTime scalar. */
  @Field()
  startAt!: Date;

  @Field()
  endAt!: Date;

  @Field({ nullable: true })
  route?: { name?: string | null } | null;

  @Field({ nullable: true })
  unit?: GqlUnitSummary | null;
}

@ObjectType('DutyCount')
export class GqlDutyCount {
  @Field()
  duties!: number;
}

@ObjectType('Route')
export class GqlRoute {
  @Field(() => ID)
  id!: string;

  @Field({ nullable: true })
  name?: string | null;

  @Field(() => [GqlPoint], { nullable: true })
  points?: GqlPoint[] | null;

  @Field(() => [GqlDuty], { nullable: true })
  duties?: GqlDuty[] | null;

  @Field(() => GqlDutyCount, { nullable: true })
  _count?: GqlDutyCount | null;
}

@ObjectType('ConflictPair')
export class GqlConflictPair {
  @Field(() => ID)
  unitId!: string;

  @Field(() => GqlDuty)
  a!: GqlDuty;

  @Field(() => GqlDuty)
  b!: GqlDuty;
}
