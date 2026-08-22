import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class RoutePointDto {
  @ApiProperty({ example: -34.6037, description: 'Latitude in decimal degrees' })
  @IsLatitude()
  lat!: number;

  @ApiProperty({ example: -58.3816, description: 'Longitude in decimal degrees' })
  @IsLongitude()
  lng!: number;

  @ApiPropertyOptional({ example: 'Plaza de Mayo', description: 'Optional waypoint name' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string | null;
}

export class CreateRouteDto {
  @ApiPropertyOptional({ example: 'Corridor A — North branch' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string | null;

  @ApiProperty({
    type: [RoutePointDto],
    description: 'Ordered geographic points. Array index defines the order.',
    minLength: 2,
  })
  @ArrayMinSize(2, { message: 'a route needs at least 2 points' })
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RoutePointDto)
  points!: RoutePointDto[];
}
