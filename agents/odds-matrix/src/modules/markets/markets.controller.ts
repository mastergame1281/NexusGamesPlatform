import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { MarketsService } from './markets.service';
import { CreateMarketDto } from './dto/create-market.dto';
import { UpdateMarketDto } from './dto/update-market.dto';
import { TenantId } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Markets')
@ApiBearerAuth()
@Controller('markets')
export class MarketsController {
  constructor(private readonly marketsService: MarketsService) {}

  @Post()
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Create a new market' })
  create(@TenantId() tenantId: string, @Body() dto: CreateMarketDto) {
    return this.marketsService.create(tenantId, dto);
  }

  @Get('event/:eventId')
  @ApiOperation({ summary: 'Get all markets for an event' })
  findByEvent(
    @TenantId() tenantId: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    return this.marketsService.findByEvent(tenantId, eventId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a market by ID' })
  findOne(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.marketsService.findOne(tenantId, id);
  }

  @Put(':id')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Update a market' })
  update(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMarketDto,
  ) {
    return this.marketsService.update(tenantId, id, dto);
  }

  @Patch(':id/suspend')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Suspend a market' })
  suspend(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.marketsService.suspend(tenantId, id);
  }

  @Patch(':id/resume')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Resume a suspended market' })
  resume(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.marketsService.resume(tenantId, id);
  }

  @Patch(':id/settle')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Settle a market with a winning selection' })
  settle(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('winning_selection') winningSelection: string,
  ) {
    return this.marketsService.settle(tenantId, id, winningSelection);
  }

  @Patch('event/:eventId/suspend-all')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Suspend all markets for an event' })
  suspendByEvent(
    @TenantId() tenantId: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    return this.marketsService.suspendByEvent(tenantId, eventId);
  }

  @Delete(':id')
  @Roles('admin', 'service')
  @ApiOperation({ summary: 'Delete a market' })
  remove(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.marketsService.remove(tenantId, id);
  }
}
