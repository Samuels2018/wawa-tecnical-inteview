import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateUnitDto {
  @ApiProperty({
    example: 'UN-101',
    description: 'Human-readable fleet code. Unique.',
  })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9 _-]*$/, {
    message: 'code may only contain letters, numbers, spaces, dashes and underscores',
  })
  code!: string;

  @ApiPropertyOptional({ example: 'Mercedes 915 — door 2' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string | null;
}
