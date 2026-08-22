import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsUUID } from 'class-validator';

export class CreateDutyDto {
  @ApiProperty({ format: 'uuid', description: 'Route to serve' })
  @IsUUID()
  routeId!: string;

  @ApiProperty({ format: 'uuid', description: 'Unit to assign' })
  @IsUUID()
  unitId!: string;

  @ApiProperty({
    example: '2026-08-21T08:00:00.000Z',
    description: 'Window start (inclusive), ISO 8601',
  })
  @IsDateString({}, { message: 'startAt must be an ISO 8601 date-time' })
  startAt!: string;

  @ApiProperty({
    example: '2026-08-21T12:00:00.000Z',
    description: 'Window end (exclusive), ISO 8601. Must be strictly after startAt.',
  })
  @IsDateString({}, { message: 'endAt must be an ISO 8601 date-time' })
  endAt!: string;
}
