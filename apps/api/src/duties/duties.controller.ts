import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CreateDutyDto } from './dto/create-duty.dto';
import { DutyQueryDto } from './dto/duty-query.dto';
import { UpdateDutyDto } from './dto/update-duty.dto';
import { DutiesService } from './duties.service';

@ApiTags('duties')
@Controller('duties')
export class DutiesController {
  constructor(private readonly dutiesService: DutiesService) {}

  @Get('conflicts')
  @ApiOperation({
    summary: 'List overlapping duty pairs per unit (assignment conflicts)',
  })
  @ApiOkResponse({ description: 'Array of conflicting pairs' })
  findConflicts() {
    return this.dutiesService.findConflicts();
  }

  @Post()
  @ApiOperation({
    summary: 'Assign a duty. Rejects with 409 if the unit already has an overlapping duty.',
  })
  @ApiCreatedResponse({ description: 'Duty assigned' })
  create(@Body() dto: CreateDutyDto) {
    return this.dutiesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List duties, optionally filtered by route and/or unit' })
  @ApiQuery({ name: 'routeId', required: false, format: 'uuid' })
  @ApiQuery({ name: 'unitId', required: false, format: 'uuid' })
  findAll(@Query() query: DutyQueryDto) {
    return this.dutiesService.findAll(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a duty window or reassign route/unit' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDutyDto) {
    return this.dutiesService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Duty removed' })
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.dutiesService.remove(id);
  }
}
