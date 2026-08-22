import { Field, InputType } from '@nestjs/graphql';
import {
  IsDateString,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

@InputType('PointInput')
export class GqlPointInput {
  @Field()
  @IsLatitude()
  lat!: number;

  @Field()
  @IsLongitude()
  lng!: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;
}

@InputType('CreateRouteInput')
export class GqlCreateRouteInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @Field(() => [GqlPointInput])
  points!: GqlPointInput[];
}

@InputType('UpdateRouteInput')
export class GqlUpdateRouteInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @Field(() => [GqlPointInput], { nullable: true })
  points?: GqlPointInput[];
}

@InputType('CreateUnitInput')
export class GqlCreateUnitInput {
  @Field()
  @IsString()
  @MaxLength(40)
  code!: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;
}

@InputType('UpdateUnitInput')
export class GqlUpdateUnitInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;
}

@InputType('CreateDutyInput')
export class GqlCreateDutyInput {
  @Field(() => String, { description: 'Route to serve' })
  @IsUUID()
  routeId!: string;

  @Field(() => String, { description: 'Unit to assign' })
  @IsUUID()
  unitId!: string;

  @Field(() => String, { description: 'ISO 8601 instant, inclusive start' })
  @IsDateString({}, { message: 'startAt must be an ISO 8601 date-time' })
  startAt!: string;

  @Field(() => String, { description: 'ISO 8601 instant, exclusive end' })
  @IsDateString({}, { message: 'endAt must be an ISO 8601 date-time' })
  endAt!: string;
}

@InputType('UpdateDutyInput')
export class GqlUpdateDutyInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  routeId?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  unitId?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString({}, { message: 'startAt must be an ISO 8601 date-time' })
  startAt?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString({}, { message: 'endAt must be an ISO 8601 date-time' })
  endAt?: string;
}
