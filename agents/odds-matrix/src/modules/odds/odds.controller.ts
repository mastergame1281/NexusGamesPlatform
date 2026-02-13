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
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { OddsService } from './odds.service';
import { CreateOddsDto } from './dto/create-odds.dto';
import { UpdateOddsDto } from './dto/update-odds.dto';
import { BulkUpdateOddsDto } from './dto/bulk-update-odds.dto';
import { TenantId } from '../../common/decorators/tenant.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Request } from 'express';

@ApiTags('Odds')
@ApiBearerAuth()
@Controller('odds')
export class OddsController {
  constructor(private readonly oddsService: OddsService) {}

  @Post()
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Create odds for a market selection' })
  create(@TenantId() tenantId: string, @Body() dto: CreateOddsDto) {
    return this.oddsService.create(tenantId, dto);
  }

  @Get('events/:eventId/odds')
  @ApiOperation({ summary: 'Get all odds for an event' })
  findByEvent(
    @TenantId() tenantId: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    return this.oddsService.findByEvent(tenantId, eventId);
  }

  @Get('market/:marketId')
  @ApiOperation({ summary: 'Get all odds for a market' })
  findByMarket(
    @TenantId() tenantId: string,
    @Param('marketId', ParseUUIDPipe) marketId: string,
  ) {
    return this.oddsService.findByMarket(tenantId, marketId);
  }

  @Get('movements/:marketId')
  @ApiOperation({ summary: 'Get odds movement history for a market' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getMovements(
    @TenantId() tenantId: string,
    @Param('marketId', ParseUUIDPipe) marketId: string,
    @Query('limit') limit?: number,
  ) {
    return this.oddsService.getMovements(tenantId, marketId, limit);
  }

  @Get('format/:decimalOdds')
  @ApiOperation({
    summary: 'Convert decimal odds to all formats',
  })
  formatOdds(@Param('decimalOdds') decimalOdds: string) {
    return this.oddsService.formatOdds(parseFloat(decimalOdds));
  }

  @Get('margin')
  @ApiOperation({
    summary: 'Calculate margin for a set of odds',
    description: 'Pass odds as comma-separated values, e.g., ?values=2.1,3.5,3.3',
  })
  @ApiQuery({ name: 'values', required: true })
  calculateMargin(@Query('values') values: string) {
    const oddsValues = values.split(',').map((v) => parseFloat(v.trim()));
    const margin = this.oddsService.calculateMargin(oddsValues);
    const fairOdds = this.oddsService.removeFairMargin(oddsValues);
    return {
      margin_percent: margin,
      original_odds: oddsValues,
      fair_odds: fairOdds,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get odds by ID' })
  findOne(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.oddsService.findOne(tenantId, id);
  }

  @Put(':id')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Update odds' })
  update(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOddsDto,
    @Req() req: Request,
  ) {
    const changedBy = (req as any).user?.sub || 'system';
    return this.oddsService.update(tenantId, id, dto, changedBy);
  }

  @Post('bulk-update')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Bulk update odds from feed or manual input' })
  bulkUpdate(
    @TenantId() tenantId: string,
    @Body() dto: BulkUpdateOddsDto,
  ) {
    return this.oddsService.bulkUpdate(tenantId, dto);
  }

  @Patch('market/:marketId/suspend')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Suspend all odds for a market' })
  suspendByMarket(
    @TenantId() tenantId: string,
    @Param('marketId', ParseUUIDPipe) marketId: string,
    @Body('reason') reason: string,
  ) {
    return this.oddsService.suspendByMarket(
      tenantId,
      marketId,
      reason || 'Manual suspension',
    );
  }

  @Patch('market/:marketId/resume')
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Resume all odds for a market' })
  resumeByMarket(
    @TenantId() tenantId: string,
    @Param('marketId', ParseUUIDPipe) marketId: string,
  ) {
    return this.oddsService.resumeByMarket(tenantId, marketId);
  }

  @Delete(':id')
  @Roles('admin', 'service')
  @ApiOperation({ summary: 'Delete odds' })
  remove(
    @TenantId() tenantId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.oddsService.remove(tenantId, id);
  }
}
