import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventStatus } from './entities/event.entity';
import { TenantId } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Events')
@ApiBearerAuth()
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Create a new event' })
  create(@TenantId() tenantId: string, @Body() dto: CreateEventDto) {
    return this.eventsService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all events with optional filters' })
  @ApiQuery({ name: 'leagueId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: EventStatus })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  findAll(
    @TenantId() tenantId: string,
    @Query('leagueId') leagueId?: string,
    @Query('status') status?: EventStatus,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
  ) {
    return this.eventsService.findAll(tenantId, {
      leagueId,
      status,
      fromDate,
      toDate,
      limit,
      offset,
    });
  }

  @Get('live')
  @ApiOperation({ summary: 'Get all live events with current odds' })
  findLive(@TenantId() tenantId: string) {
    return this.eventsService.findLive(tenantId);
  }

  @Get('upcoming')
  @ApiOperation({ summary: 'Get upcoming events' })
  @ApiQuery({ name: 'hours', required: false, type: Number })
  findUpcoming(
    @TenantId() tenantId: string,
    @Query('hours') hours?: number,
  ) {
    return this.eventsService.findUpcoming(tenantId, hours);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an event by ID with markets and odds' })
  findOne(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.eventsService.findOne(tenantId, id);
  }

  @Put(':id')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Update an event' })
  update(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEventDto,
  ) {
    return this.eventsService.update(tenantId, id, dto);
  }

  @Patch(':id/status')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Update event status' })
  updateStatus(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: EventStatus,
  ) {
    return this.eventsService.updateStatus(tenantId, id, status);
  }

  @Delete(':id')
  @Roles('admin', 'service')
  @ApiOperation({ summary: 'Delete an event' })
  remove(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.eventsService.remove(tenantId, id);
  }
}
