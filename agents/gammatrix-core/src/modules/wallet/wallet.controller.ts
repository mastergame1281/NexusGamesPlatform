import { Controller, Get, Post, Param, Body, Query, HttpCode, HttpStatus, Req } from '@nestjs/common';
import { Request } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery } from '@nestjs/swagger';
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
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('wallets')
@Controller('wallets')
@ApiBearerAuth()
export class WalletController {
  constructor(private walletService: WalletService) {}

  @Post()
  @ApiOperation({ summary: 'Create new wallet for player' })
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
  @ApiOperation({ summary: 'Get all wallets for a player' })
  @ApiResponse({ status: 200, description: 'Player wallets', type: [WalletResponseDto] })
  findByPlayer(@Param('playerId') playerId: string, @Req() req: Request) {
    const tenantId = (req as any).user?.tenantId;
    return this.walletService.findByPlayer(playerId, tenantId);
  }

  @Get('player/:playerId/currency/:currency')
  @ApiOperation({ summary: 'Get player wallet by currency' })
  @ApiQuery({ name: 'walletType', enum: WalletType, required: false })
  @ApiResponse({ status: 200, description: 'Wallet found', type: WalletResponseDto })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  findByPlayerAndCurrency(
    @Param('playerId') playerId: string,
    @Param('currency') currency: string,
    @Query('walletType') walletType?: WalletType,
    @Req() req?: Request,
  ) {
    const tenantId = (req as any)?.user?.tenantId;
    return this.walletService.findByPlayerAndCurrency(playerId, currency, walletType, tenantId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get wallet by ID' })
  @ApiResponse({ status: 200, description: 'Wallet found', type: WalletResponseDto })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  findOne(@Param('id') id: string) {
    return this.walletService.findOne(id);
  }

  @Get(':id/balance')
  @ApiOperation({ summary: 'Get wallet available balance' })
  @ApiResponse({ status: 200, description: 'Balance returned' })
  async getBalance(@Param('id') id: string) {
    const balance = await this.walletService.getBalance(id);
    return { balance };
  }

  @Post(':id/credit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Credit funds to wallet (deposits, wins, bonuses)' })
  @ApiResponse({ status: 200, description: 'Wallet credited', type: WalletOperationResponseDto })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  @ApiResponse({ status: 409, description: 'Duplicate transaction (idempotency)' })
  async credit(@Param('id') id: string, @Body() dto: CreditWalletDto) {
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
  @ApiOperation({ summary: 'Debit funds from wallet (withdrawals, bets, fees)' })
  @ApiResponse({ status: 200, description: 'Wallet debited', type: WalletOperationResponseDto })
  @ApiResponse({ status: 400, description: 'Insufficient balance' })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  @ApiResponse({ status: 409, description: 'Duplicate transaction (idempotency)' })
  async debit(@Param('id') id: string, @Body() dto: DebitWalletDto) {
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
  @ApiOperation({ summary: 'Reserve funds for pending operations' })
  @ApiResponse({ status: 200, description: 'Funds reserved' })
  @ApiResponse({ status: 400, description: 'Insufficient balance' })
  async reserve(@Param('id') id: string, @Body('amount') amount: number) {
    await this.walletService.reserve(id, amount);
    const wallet = await this.walletService.findOne(id);
    return { success: true, wallet, message: `Reserved ${amount}` };
  }

  @Post(':id/release')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Release reserved funds' })
  @ApiResponse({ status: 200, description: 'Funds released' })
  @ApiResponse({ status: 400, description: 'Insufficient reserved balance' })
  async release(@Param('id') id: string, @Body('amount') amount: number) {
    await this.walletService.release(id, amount);
    const wallet = await this.walletService.findOne(id);
    return { success: true, wallet, message: `Released ${amount}` };
  }

  @Post(':id/commit-reserved')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Commit reserved funds (for completed withdrawals)' })
  @ApiResponse({ status: 200, description: 'Reserved funds committed', type: WalletOperationResponseDto })
  @ApiResponse({ status: 400, description: 'Insufficient reserved balance' })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  async commitReserved(@Param('id') id: string, @Body() dto: DebitWalletDto) {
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
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Lock wallet (fraud prevention, investigation) - Admin/Operator only' })
  @ApiResponse({ status: 200, description: 'Wallet locked' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  async lock(@Param('id') id: string, @Body() dto: LockWalletDto) {
    const wallet = await this.walletService.lock(id, dto.reason, dto.lockedBy);
    return { success: true, wallet, message: 'Wallet locked' };
  }

  @Post(':id/unlock')
  @HttpCode(HttpStatus.OK)
  @Roles('admin', 'operator', 'service')
  @ApiOperation({ summary: 'Unlock wallet - Admin/Operator only' })
  @ApiResponse({ status: 200, description: 'Wallet unlocked' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Wallet not found' })
  async unlock(@Param('id') id: string, @Body() dto: UnlockWalletDto) {
    const wallet = await this.walletService.unlock(id, dto.unlockedBy);
    return { success: true, wallet, message: 'Wallet unlocked' };
  }
}
