import { Controller, Get, Put, Post, Delete, Param, Body, UseGuards, Query, HttpCode, HttpStatus, ForbiddenException, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { PlayerService, PlayerFilters } from './player.service';
import { UpdatePlayerDto } from './dto/update-player.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ResponsibleGamingLimitsDto, SelfExclusionDto, CheckDepositLimitDto } from './dto/responsible-gaming.dto';
import { ServiceAuthGuard } from '../auth/guards/service-auth.guard';
import { TenantGuard } from '../../common/guards/tenant.guard';
import { PlayerAccessGuard } from '../../common/guards/player-access.guard';
import { TenantScope } from '../../common/decorators/tenant-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

// Note: JwtAuthCentralizedGuard is applied globally in app.module.ts
// No need to add JwtAuthGuard to individual routes

@ApiTags('players')
@Controller('players')
@ApiBearerAuth()
export class PlayerController {
  private readonly logger = new Logger(PlayerController.name);

  constructor(private playerService: PlayerService) {}

  private isAdminOrService(user: any): boolean {
    if (user.type === 'service' || user.isService) return true;
    if (user.type === 'admin' || user.type === 'ADMIN' || user.isAdmin) return true;
    if (Array.isArray(user.roles)) {
      return user.roles.some((r: string) =>
        ['admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN'].includes(r),
      );
    }
    return false;
  }

  @Get()
  @UseGuards(TenantGuard)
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

  /**
   * Get current player's profile (from JWT)
   * GET /api/v1/players/me
   * NOTE: Static routes must be defined BEFORE parameterized routes
   */
  @Get('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get current player profile' })
  @ApiResponse({ status: 200, description: 'Player profile returned' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - not a player' })
  async getMyProfile(@CurrentUser() user: any) {
    // If user is admin/service, they don't have a player profile
    if (user.type === 'admin' || user.type === 'ADMIN' || user.type === 'service') {
      throw new ForbiddenException('Admin/service accounts do not have player profiles');
    }
    // Fetch the full player record to include the account number (not stored in JWT)
    const player = await this.playerService.findOne(user.sub, user.tenantId);
    return {
      id: user.sub,
      email: user.email,
      tenantId: user.tenantId,
      type: user.type,
      roles: user.roles,
      accountNumber: player.accountNumber ?? null,
    };
  }

  /**
   * Look up a player by account number — internal service use only.
   * GET /api/v1/players/by-account-number?accountNumber=ACC-123456&tenantId=xxx
   * Requires X-Internal-Api-Key header (ServiceAuthGuard).
   */
  @Get('by-account-number')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Get player by account number (internal service use)' })
  @ApiQuery({ name: 'accountNumber', required: true, type: String })
  @ApiQuery({ name: 'tenantId', required: true, type: String })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: true })
  @ApiResponse({ status: 200, description: 'Player found' })
  @ApiResponse({ status: 400, description: 'accountNumber and tenantId are required' })
  @ApiResponse({ status: 404, description: 'Player not found' })
  async getByAccountNumber(
    @Query('accountNumber') accountNumber: string,
    @Query('tenantId') tenantId: string,
  ) {
    if (!accountNumber || !tenantId) {
      throw new BadRequestException('accountNumber and tenantId are required');
    }
    const player = await this.playerService.findByAccountNumber(accountNumber, tenantId);
    if (!player) {
      throw new NotFoundException(`Player not found for account number: ${accountNumber}`);
    }
    return {
      id: player.id,
      accountNumber: player.accountNumber,
      email: player.email,
      username: player.username,
      firstName: player.firstName,
      lastName: player.lastName,
      status: player.status,
      tenantId: player.tenantId,
    };
  }

  /**
   * Get player by ID
   * Authorization:
   * - Players can only access their own profile
   * - Admins can access players in their tenant
   * - Super admins can access any player
   * - Service accounts can access any player
   */
  @Get(':id')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Get player by ID' })
  @ApiResponse({ status: 200, description: 'Player found' })
  @ApiResponse({ status: 403, description: 'Cannot access other player data' })
  @ApiResponse({ status: 404, description: 'Player not found' })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    const tenantId = this.isAdminOrService(user) ? user.tenantId : undefined;
    return this.playerService.findOne(id, tenantId);
  }

  /**
   * Update player
   * Authorization:
   * - Players can only update their own profile (limited fields)
   * - Admins can update players in their tenant
   * - Super admins can update any player
   */
  @Put(':id')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Update player' })
  @ApiResponse({ status: 200, description: 'Player updated' })
  @ApiResponse({ status: 403, description: 'Cannot update other player data' })
  update(@Param('id') id: string, @Body() dto: UpdatePlayerDto) {
    return this.playerService.update(id, dto);
  }

  /**
   * Update player status - Admin only
   * Authorization:
   * - Only admins can change player status
   * - Tenant admins can only modify players in their tenant
   */
  @Put(':id/status')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Update player status (ACTIVE, SUSPENDED, BANNED)' })
  @ApiResponse({ status: 200, description: 'Player status updated' })
  @ApiResponse({ status: 403, description: 'Forbidden - admin access required' })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: { status: 'ACTIVE' | 'SUSPENDED' | 'BANNED'; reason?: string },
    @CurrentUser() user: any,
  ) {
    if (!this.isAdminOrService(user)) {
      throw new ForbiddenException('Admin access required to change player status');
    }
    return this.playerService.updateStatus(id, dto.status, dto.reason);
  }

  /**
   * Reset player password - Admin only
   */
  @Put(':id/password')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Reset player password (admin only)' })
  @ApiResponse({ status: 200, description: 'Password updated successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - admin access required' })
  @ApiResponse({ status: 404, description: 'Player not found' })
  async resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() user: any,
  ) {
    if (!this.isAdminOrService(user)) {
      throw new ForbiddenException('Admin access required to reset player password');
    }
    const adminId = user.sub || user.id;
    await this.playerService.resetPassword(id, dto.newPassword, adminId);
    return { message: 'Password updated successfully' };
  }

  /**
   * Manually verify player email/phone - Admin only
   * Authorization:
   * - Only admins can manually verify players
   * - Tenant admins can only verify players in their tenant
   */
  @Put(':id/verify')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Manually verify player email/phone (admin only)' })
  @ApiResponse({ status: 200, description: 'Player verified' })
  @ApiResponse({ status: 400, description: 'Must specify at least one verification type' })
  @ApiResponse({ status: 403, description: 'Forbidden - admin access required' })
  verifyPlayer(
    @Param('id') id: string,
    @Body() dto: { emailVerified?: boolean; phoneVerified?: boolean },
    @CurrentUser() user: any,
  ) {
    if (!this.isAdminOrService(user)) {
      throw new ForbiddenException('Admin access required to manually verify players');
    }
    const adminId = user.sub || user.id;
    return this.playerService.verifyPlayer(id, dto.emailVerified || false, dto.phoneVerified || false, adminId);
  }

  /**
   * Suspend player (legacy) - Admin only
   * Authorization:
   * - Only admins can suspend players
   * - Tenant admins can only suspend players in their tenant
   */
  @Put(':id/suspend')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Suspend player (legacy)' })
  @ApiResponse({ status: 200, description: 'Player suspended' })
  @ApiResponse({ status: 403, description: 'Forbidden - admin access required' })
  suspend(@Param('id') id: string, @CurrentUser() user: any) {
    if (!this.isAdminOrService(user)) {
      throw new ForbiddenException('Admin access required to suspend players');
    }
    return this.playerService.suspend(id);
  }

  /**
   * Activate player (legacy) - Admin only
   * Authorization:
   * - Only admins can activate players
   * - Tenant admins can only activate players in their tenant
   */
  @Put(':id/activate')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Activate player (legacy)' })
  @ApiResponse({ status: 200, description: 'Player activated' })
  @ApiResponse({ status: 403, description: 'Forbidden - admin access required' })
  activate(@Param('id') id: string, @CurrentUser() user: any) {
    if (!this.isAdminOrService(user)) {
      throw new ForbiddenException('Admin access required to activate players');
    }
    return this.playerService.activate(id);
  }

  /**
   * Delete player - Admin only
   * Authorization:
   * - Only admins can delete players
   * - Tenant admins can only delete players in their tenant
   */
  @Delete(':id')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Delete player' })
  @ApiResponse({ status: 200, description: 'Player deleted' })
  @ApiResponse({ status: 403, description: 'Forbidden - admin access required' })
  delete(@Param('id') id: string, @CurrentUser() user: any) {
    if (!this.isAdminOrService(user)) {
      throw new ForbiddenException('Admin access required to delete players');
    }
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

  /**
   * Update player responsible gaming limits
   * Authorization:
   * - Players can update their own limits
   * - Admins can update any player's limits in their tenant
   */
  @Put(':id/limits')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Update player responsible gaming limits' })
  @ApiResponse({ status: 200, description: 'Limits updated' })
  @ApiResponse({ status: 400, description: 'Invalid limits (cannot increase immediately)' })
  @ApiResponse({ status: 403, description: 'Cannot update other player limits' })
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

  /**
   * Self-exclude player from platform
   * Authorization:
   * - Players can only self-exclude themselves
   * - Admins can self-exclude players in their tenant
   */
  @Post(':id/self-exclude')
  @HttpCode(HttpStatus.OK)
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Self-exclude player from platform' })
  @ApiResponse({ status: 200, description: 'Player self-excluded' })
  @ApiResponse({ status: 403, description: 'Cannot self-exclude other players' })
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
