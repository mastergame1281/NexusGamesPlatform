import { Controller, Get, Post, Param, Body, Query, HttpCode, HttpStatus, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery, ApiHeader } from '@nestjs/swagger';
import { Request } from 'express';
import { WalletService } from './wallet.service';
import {
  CreateWalletDto,
  CreditWalletDto,
  DebitWalletDto,
  LockWalletDto,
  UnlockWalletDto,
  WalletResponseDto,
  WalletOperationResponseDto
} from './dto/wallet.dto';
import { WalletType } from './entities/wallet.entity';
import { ServiceOrJwtAuthGuard } from '../../common/guards/service-or-jwt-auth.guard';
import { ServiceAuthGuard } from '../auth/guards/service-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('wallets')
@Controller('wallets')
@ApiBearerAuth()
export class WalletController {
  constructor(private walletService: WalletService) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  private isInternalService(req: Request): boolean {
    const user = (req as any).user;
    return user?.isInternalService === true;
  }

  @Post()
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Create new wallet for player (internal service use)' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: true })
  @ApiResponse({ status: 201, description: 'Wallet created', type: WalletResponseDto })
  @ApiResponse({ status: 400, description: 'Wallet already exists' })
  async create(@Body() dto: CreateWalletDto) {
    const wallet = await this.walletService.createWallet(
      dto.playerId,
      dto.currency,
      dto.walletType || WalletType.REAL_MONEY,
    );
    return { success: true, wallet };
  }

  @Get('player/:playerId')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get all wallets for a player' })
  @ApiResponse({ status: 200, description: 'Player wallets', type: [WalletResponseDto] })
  async findByPlayer(@Param('playerId') playerId: string, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyPlayerTenant(playerId, tenantId);
    }
    return this.walletService.findByPlayer(playerId);
  }

  @Get('player/:playerId/currency/:currency')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get player wallet by currency' })
  @ApiQuery({ name: 'walletType', enum: WalletType, required: false })
  @ApiResponse({ status: 200, description: 'Wallet found', type: WalletResponseDto })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  async findByPlayerAndCurrency(
    @Param('playerId') playerId: string,
    @Param('currency') currency: string,
    @Query('walletType') walletType: WalletType | undefined,
    @Req() req: Request,
  ) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyPlayerTenant(playerId, tenantId);
    }
    return this.walletService.findByPlayerAndCurrency(playerId, currency, walletType);
  }

  @Get(':id')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get wallet by ID' })
  @ApiResponse({ status: 200, description: 'Wallet found', type: WalletResponseDto })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  async findOne(@Param('id') id: string, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyWalletTenant(id, tenantId);
    }
    return this.walletService.findOne(id);
  }

  @Get(':id/balance')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get wallet available balance' })
  @ApiResponse({ status: 200, description: 'Balance returned' })
  async getBalance(@Param('id') id: string, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyWalletTenant(id, tenantId);
    }
    const balance = await this.walletService.getBalance(id);
    return { balance };
  }

  @Post(':id/credit')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Credit funds to wallet (deposits, wins, bonuses)' })
  @ApiResponse({ status: 200, description: 'Wallet credited', type: WalletOperationResponseDto })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  @ApiResponse({ status: 409, description: 'Duplicate transaction (idempotency)' })
  async credit(@Param('id') id: string, @Body() dto: CreditWalletDto, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyWalletTenant(id, tenantId);
    }
    const wallet = await this.walletService.credit(
      id,
      dto.amount,
      dto.type,
      {
        transactionId: dto.transactionId,
        description: dto.description,
        ...dto.metadata,
      },
    );
    return {
      success: true,
      wallet,
      transactionId: dto.transactionId,
      message: `Credited ${dto.amount} ${wallet.currency}`,
    };
  }

  @Post(':id/debit')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Debit funds from wallet (withdrawals, bets, fees)' })
  @ApiResponse({ status: 200, description: 'Wallet debited', type: WalletOperationResponseDto })
  @ApiResponse({ status: 400, description: 'Insufficient balance' })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  @ApiResponse({ status: 409, description: 'Duplicate transaction (idempotency)' })
  async debit(@Param('id') id: string, @Body() dto: DebitWalletDto, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyWalletTenant(id, tenantId);
    }
    const wallet = await this.walletService.debit(
      id,
      dto.amount,
      dto.type,
      {
        transactionId: dto.transactionId,
        description: dto.description,
        ...dto.metadata,
      },
    );
    return {
      success: true,
      wallet,
      transactionId: dto.transactionId,
      message: `Debited ${dto.amount} ${wallet.currency}`,
    };
  }

  @Post(':id/reserve')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Reserve funds for pending operations' })
  @ApiResponse({ status: 200, description: 'Funds reserved' })
  @ApiResponse({ status: 400, description: 'Insufficient balance' })
  async reserve(@Param('id') id: string, @Body('amount') amount: number, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyWalletTenant(id, tenantId);
    }
    await this.walletService.reserve(id, amount);
    const wallet = await this.walletService.findOne(id);
    return { success: true, wallet, message: `Reserved ${amount}` };
  }

  @Post(':id/release')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Release reserved funds' })
  @ApiResponse({ status: 200, description: 'Funds released' })
  @ApiResponse({ status: 400, description: 'Insufficient reserved balance' })
  async release(@Param('id') id: string, @Body('amount') amount: number, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyWalletTenant(id, tenantId);
    }
    await this.walletService.release(id, amount);
    const wallet = await this.walletService.findOne(id);
    return { success: true, wallet, message: `Released ${amount}` };
  }

  @Post(':id/commit-reserved')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Commit reserved funds (for completed withdrawals)' })
  @ApiResponse({ status: 200, description: 'Reserved funds committed', type: WalletOperationResponseDto })
  @ApiResponse({ status: 400, description: 'Insufficient reserved balance' })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  async commitReserved(@Param('id') id: string, @Body() dto: DebitWalletDto, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyWalletTenant(id, tenantId);
    }
    const wallet = await this.walletService.commitReserved(
      id,
      dto.amount,
      dto.type,
      {
        transactionId: dto.transactionId,
        description: dto.description,
        ...dto.metadata,
      },
    );
    return {
      success: true,
      wallet,
      transactionId: dto.transactionId,
      message: `Committed reserved ${dto.amount} ${wallet.currency}`,
    };
  }

  @Post(':id/lock')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceOrJwtAuthGuard)
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Lock wallet (fraud prevention, investigation) - Admin/Operator only' })
  @ApiResponse({ status: 200, description: 'Wallet locked' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  async lock(@Param('id') id: string, @Body() dto: LockWalletDto, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyWalletTenant(id, tenantId);
    }
    const wallet = await this.walletService.lock(id, dto.reason, dto.lockedBy);
    return { success: true, wallet, message: 'Wallet locked' };
  }

  @Post(':id/unlock')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ServiceOrJwtAuthGuard)
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Unlock wallet - Admin/Operator only' })
  @ApiResponse({ status: 200, description: 'Wallet unlocked' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  async unlock(@Param('id') id: string, @Body() dto: UnlockWalletDto, @Req() req: Request) {
    if (!this.isInternalService(req)) {
      const tenantId = this.getTenantId(req);
      await this.walletService.verifyWalletTenant(id, tenantId);
    }
    const wallet = await this.walletService.unlock(id, dto.unlockedBy);
    return { success: true, wallet, message: 'Wallet unlocked' };
  }
}
