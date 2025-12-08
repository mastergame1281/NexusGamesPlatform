import { Controller, Get, Put, Post, Delete, Param, Body, UseGuards, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { PlayerService, PlayerFilters } from './player.service';
import { UpdatePlayerDto } from './dto/update-player.dto';
import { ResponsibleGamingLimitsDto, SelfExclusionDto, CheckDepositLimitDto } from './dto/responsible-gaming.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ServiceAuthGuard } from '../auth/guards/service-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { TenantScope } from '../../common/decorators/tenant-scope.decorator';

@ApiTags('players')
@Controller('players')
@ApiBearerAuth()
export class PlayerController {
  constructor(private playerService: PlayerService) {}

  @Get()
  @UseGuards(JwtAuthGuard, TenantGuard)
  @ApiOperation({ summary: 'Get players list with pagination (tenant-scoped)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'vipTier', required: false, type: String })
  @ApiQuery({ name: 'tenantId', required: false, type: String, description: 'Filter by tenant (super admin only)' })
  findAll(
    @TenantScope() tenantId: string | null,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('vipTier') vipTier?: string,
  ) {
    const filters: PlayerFilters = {
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      status,
      search,
      vipTier,
      tenantId: tenantId || undefined, // Apply tenant filter (null = all for super admin)
    };
    return this.playerService.findAllPaginated(filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get player by ID' })
  findOne(@Param('id') id: string) {
    return this.playerService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update player' })
  update(@Param('id') id: string, @Body() dto: UpdatePlayerDto) {
    return this.playerService.update(id, dto);
  }

  @Put(':id/status')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Update player status (ACTIVE, SUSPENDED, BANNED)' })
  @ApiResponse({ status: 200, description: 'Player status updated' })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: { status: 'ACTIVE' | 'SUSPENDED' | 'BANNED'; reason?: string },
  ) {
    return this.playerService.updateStatus(id, dto.status, dto.reason);
  }

  @Put(':id/suspend')
  @ApiOperation({ summary: 'Suspend player (legacy)' })
  suspend(@Param('id') id: string) {
    return this.playerService.suspend(id);
  }

  @Put(':id/activate')
  @ApiOperation({ summary: 'Activate player (legacy)' })
  activate(@Param('id') id: string) {
    return this.playerService.activate(id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Delete player' })
  delete(@Param('id') id: string) {
    return this.playerService.delete(id);
  }

  @Get(':id/wallets')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Get all wallets for a player' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: false })
  @ApiResponse({ status: 200, description: 'Player wallets returned' })
  getPlayerWallets(@Param('id') id: string) {
    return this.playerService.getPlayerWallets(id);
  }

  @Get(':id/limits')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Get player responsible gaming limits' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: false })
  @ApiResponse({ status: 200, description: 'Player limits returned' })
  getLimits(@Param('id') id: string) {
    return this.playerService.getLimits(id);
  }

  @Put(':id/limits')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Update player responsible gaming limits' })
  @ApiResponse({ status: 200, description: 'Limits updated' })
  @ApiResponse({ status: 400, description: 'Invalid limits (cannot increase immediately)' })
  updateLimits(@Param('id') id: string, @Body() dto: ResponsibleGamingLimitsDto) {
    return this.playerService.updateLimits(id, dto);
  }

  @Post(':id/check-deposit-limit')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Check if deposit amount is within player limits' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: false })
  @ApiResponse({ status: 200, description: 'Limit check result' })
  checkDepositLimit(@Param('id') id: string, @Body() dto: CheckDepositLimitDto) {
    return this.playerService.checkDepositLimit(id, dto.amount);
  }

  @Post(':id/self-exclude')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Self-exclude player from platform' })
  @ApiResponse({ status: 200, description: 'Player self-excluded' })
  selfExclude(@Param('id') id: string, @Body() dto: SelfExclusionDto) {
    return this.playerService.selfExclude(id, dto);
  }

  @Post(':id/freeze')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Freeze player account (admin/compliance)' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: false })
  @ApiResponse({ status: 200, description: 'Player account frozen' })
  freeze(@Param('id') id: string, @Body('reason') reason: string) {
    return this.playerService.freeze(id, reason);
  }
}
