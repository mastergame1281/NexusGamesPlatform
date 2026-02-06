import { Controller, Get, Post, Put, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam } from '@nestjs/swagger';
import { AllocationService } from './allocation.service';
import {
  CreateAllocationDto,
  BulkAllocateDto,
  UseRoundDto,
  CancelAllocationDto,
  AllocationQueryDto,
} from './dto/allocation.dto';

@ApiTags('allocations')
@Controller('allocations')
export class AllocationController {
  private readonly logger = new Logger(AllocationController.name);

  constructor(private readonly allocationService: AllocationService) {}

  @Post()
  @ApiOperation({ summary: 'Allocate free rounds to a player from a campaign' })
  async allocate(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreateAllocationDto,
  ) {
    this.logger.log(`POST /allocations - Allocating for tenant ${tenantId}`);
    return this.allocationService.allocate(tenantId, dto);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Bulk allocate free rounds to multiple players' })
  async bulkAllocate(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: BulkAllocateDto,
  ) {
    this.logger.log(`POST /allocations/bulk - Bulk allocating for tenant ${tenantId}`);
    return this.allocationService.bulkAllocate(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all allocations (admin, filterable)' })
  async findAll(
    @Headers('x-tenant-id') tenantId: string,
    @Query() query: AllocationQueryDto,
  ) {
    this.logger.log(`GET /allocations - Listing for tenant ${tenantId}`);
    return this.allocationService.findAll(tenantId, query);
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get all allocations for a player' })
  @ApiParam({ name: 'playerId', description: 'Player ID' })
  async getPlayerAllocations(
    @Headers('x-tenant-id') tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    this.logger.log(`GET /allocations/player/${playerId} for tenant ${tenantId}`);
    return this.allocationService.getPlayerAllocations(tenantId, playerId);
  }

  @Get('player/:playerId/active')
  @ApiOperation({ summary: 'Get active allocations for a player' })
  @ApiParam({ name: 'playerId', description: 'Player ID' })
  async getPlayerActive(
    @Headers('x-tenant-id') tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    this.logger.log(`GET /allocations/player/${playerId}/active for tenant ${tenantId}`);
    return this.allocationService.getPlayerActiveAllocations(tenantId, playerId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get allocation by ID' })
  @ApiParam({ name: 'id', description: 'Allocation UUID' })
  async findById(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`GET /allocations/${id} for tenant ${tenantId}`);
    return this.allocationService.findById(tenantId, id);
  }

  @Post(':id/use')
  @ApiOperation({ summary: 'Use a free round (called by game engine on spin)' })
  @ApiParam({ name: 'id', description: 'Allocation UUID' })
  async useRound(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() dto: UseRoundDto,
  ) {
    this.logger.log(`POST /allocations/${id}/use for tenant ${tenantId}`);
    return this.allocationService.useRound(tenantId, id, dto);
  }

  @Post(':id/wager')
  @ApiOperation({ summary: 'Record wagering progress on a completed allocation' })
  @ApiParam({ name: 'id', description: 'Allocation UUID' })
  async completeWagering(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body('betAmount') betAmount: number,
  ) {
    this.logger.log(`POST /allocations/${id}/wager for tenant ${tenantId}`);
    return this.allocationService.completeWagering(tenantId, id, betAmount);
  }

  @Put(':id/cancel')
  @ApiOperation({ summary: 'Cancel an allocation' })
  @ApiParam({ name: 'id', description: 'Allocation UUID' })
  async cancel(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() dto: CancelAllocationDto,
  ) {
    this.logger.log(`PUT /allocations/${id}/cancel for tenant ${tenantId}`);
    return this.allocationService.cancel(tenantId, id, dto);
  }
}
