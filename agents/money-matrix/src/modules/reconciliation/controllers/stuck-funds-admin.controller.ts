import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThanOrEqual, MoreThanOrEqual, Between } from 'typeorm';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { RolesGuard, Roles } from '@common/guards/roles.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { Request } from 'express';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import {
  StuckFundsQueryDto,
  StuckFundsActionDto,
  StuckFundsResponseDto,
  StuckFundsSummaryDto,
  StuckFundsStatus,
} from '../dto/stuck-funds.dto';

@ApiTags('Stuck Funds Admin')
@Controller('admin/reconciliation/stuck-funds')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class StuckFundsAdminController {
  private readonly logger = new Logger(StuckFundsAdminController.name);

  /**
   * Statuses considered "stuck" - funds reserved but transaction not finalized
   */
  private static readonly STUCK_STATUSES = [
    TransactionStatus.PROCESSING,
    TransactionStatus.AUTHORIZED,
    TransactionStatus.PENDING,
  ];

  /**
   * Age threshold in hours before a transaction is considered stuck
   */
  private static readonly STUCK_THRESHOLD_HOURS = 2;

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>,
    private readonly gammatrixClient: GammatrixCoreClient,
  ) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  /**
   * GET /api/v1/admin/reconciliation/stuck-funds
   * List all stuck fund discrepancies
   */
  @Get()
  @Roles('admin', 'INTERNAL')
  @ApiOperation({ summary: 'List stuck fund discrepancies' })
  @ApiResponse({ status: 200, description: 'Stuck funds list retrieved' })
  async listStuckFunds(
    @Query() query: StuckFundsQueryDto,
    @Req() req: Request,
  ): Promise<{ data: StuckFundsResponseDto[]; total: number; page: number; limit: number }> {
    const tenantId = this.getTenantId(req);
    const { status = StuckFundsStatus.OPEN, page = 0, limit = 20, fromDate, toDate } = query;
    const skip = page * limit;

    const thresholdDate = new Date(
      Date.now() - StuckFundsAdminController.STUCK_THRESHOLD_HOURS * 60 * 60 * 1000,
    );

    const where: any = { tenantId };

    if (status === StuckFundsStatus.OPEN) {
      where.status = In(StuckFundsAdminController.STUCK_STATUSES);
      where.createdAt = LessThanOrEqual(thresholdDate);
    } else if (status === StuckFundsStatus.RESOLVED) {
      where.status = In([TransactionStatus.SUCCESS, TransactionStatus.CANCELLED]);
      where.metadata = { fundsReleased: true };
    }
    // StuckFundsStatus.ALL - no status filter beyond date range

    if (fromDate && toDate) {
      where.createdAt = Between(fromDate, toDate);
    } else if (fromDate) {
      where.createdAt = MoreThanOrEqual(fromDate);
    } else if (toDate && status !== StuckFundsStatus.OPEN) {
      where.createdAt = LessThanOrEqual(toDate);
    }

    const [transactions, total] = await this.transactionRepository.findAndCount({
      where,
      order: { createdAt: 'ASC' },
      skip,
      take: limit,
    });

    const data: StuckFundsResponseDto[] = transactions.map((tx) =>
      this.mapToStuckFundsResponse(tx),
    );

    return { data, total, page, limit };
  }

  /**
   * GET /api/v1/admin/reconciliation/stuck-funds/summary
   * Get summary statistics for stuck funds
   */
  @Get('summary')
  @Roles('admin', 'INTERNAL')
  @ApiOperation({ summary: 'Get stuck funds summary statistics' })
  @ApiResponse({ status: 200, description: 'Summary retrieved', type: StuckFundsSummaryDto })
  async getStuckFundsSummary(
    @Req() req: Request,
  ): Promise<StuckFundsSummaryDto> {
    const tenantId = this.getTenantId(req);
    const thresholdDate = new Date(
      Date.now() - StuckFundsAdminController.STUCK_THRESHOLD_HOURS * 60 * 60 * 1000,
    );

    const openTransactions = await this.transactionRepository.find({
      where: {
        tenantId,
        status: In(StuckFundsAdminController.STUCK_STATUSES),
        createdAt: LessThanOrEqual(thresholdDate),
      },
      order: { createdAt: 'ASC' },
    });

    const resolvedCount = await this.transactionRepository.count({
      where: {
        tenantId,
        status: In([TransactionStatus.SUCCESS, TransactionStatus.CANCELLED]),
      },
    });

    const byCurrency: Record<string, { count: number; amount: string }> = {};
    let totalAmountStuck = 0;

    for (const tx of openTransactions) {
      const curr = tx.currency;
      const amount = parseFloat(tx.amount) || 0;
      if (!byCurrency[curr]) {
        byCurrency[curr] = { count: 0, amount: '0' };
      }
      byCurrency[curr].count += 1;
      byCurrency[curr].amount = (parseFloat(byCurrency[curr].amount) + amount).toFixed(8);
      totalAmountStuck += amount;
    }

    return {
      totalStuck: openTransactions.length + resolvedCount,
      totalOpen: openTransactions.length,
      totalResolved: resolvedCount,
      totalAmountStuck: totalAmountStuck.toFixed(8),
      oldestStuckDate: openTransactions.length > 0 ? openTransactions[0].createdAt : null,
      byCurrency,
    };
  }

  /**
   * POST /api/v1/admin/reconciliation/stuck-funds/:transactionId/release
   * Manually release stuck funds back to player's available balance
   */
  @Post(':transactionId/release')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manually release stuck funds' })
  @ApiParam({ name: 'transactionId', description: 'Transaction ID' })
  @ApiResponse({ status: 200, description: 'Funds released' })
  @ApiResponse({ status: 404, description: 'Transaction not found' })
  async releaseFunds(
    @Param('transactionId') transactionId: string,
    @Body() dto: StuckFundsActionDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const transaction = await this.findStuckTransaction(transactionId, tenantId);
    const walletId = this.extractWalletId(transaction);
    const amount = parseFloat(transaction.amount);

    this.logger.warn(
      `Admin ${user.sub} releasing stuck funds: txn=${transactionId}, wallet=${walletId}, amount=${amount}, tenant=${tenantId}`,
    );

    await this.gammatrixClient.releaseFunds(walletId, amount);

    transaction.status = TransactionStatus.CANCELLED;
    transaction.metadata = {
      ...transaction.metadata,
      fundsReleased: true,
      releasedBy: user.sub,
      releasedAt: new Date().toISOString(),
      releaseReason: dto.reason || 'Manual admin release',
      releaseNotes: dto.notes,
      auditAction: 'MANUAL_RELEASE',
    };
    transaction.completedAt = new Date();

    const updated = await this.transactionRepository.save(transaction);

    this.logger.log(`Stuck funds released: txn=${transactionId}, admin=${user.sub}`);

    return {
      success: true,
      message: 'Funds released successfully',
      transaction: this.mapToStuckFundsResponse(updated),
    };
  }

  /**
   * POST /api/v1/admin/reconciliation/stuck-funds/:transactionId/commit
   * Manually commit stuck reserved funds (deduct from balance)
   */
  @Post(':transactionId/commit')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manually commit stuck reserved funds' })
  @ApiParam({ name: 'transactionId', description: 'Transaction ID' })
  @ApiResponse({ status: 200, description: 'Funds committed' })
  @ApiResponse({ status: 404, description: 'Transaction not found' })
  async commitFunds(
    @Param('transactionId') transactionId: string,
    @Body() dto: StuckFundsActionDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const transaction = await this.findStuckTransaction(transactionId, tenantId);
    const walletId = this.extractWalletId(transaction);
    const amount = parseFloat(transaction.amount);

    this.logger.warn(
      `Admin ${user.sub} committing stuck funds: txn=${transactionId}, wallet=${walletId}, amount=${amount}, tenant=${tenantId}`,
    );

    await this.gammatrixClient.commitReservedFunds(walletId, amount, {
      transactionId: transaction.id,
      source: 'WITHDRAWAL',
      description: `Manual admin commit: ${dto.reason || 'Stuck funds resolution'}`,
    });

    transaction.status = TransactionStatus.SUCCESS;
    transaction.metadata = {
      ...transaction.metadata,
      fundsCommitted: true,
      committedBy: user.sub,
      committedAt: new Date().toISOString(),
      commitReason: dto.reason || 'Manual admin commit',
      commitNotes: dto.notes,
      auditAction: 'MANUAL_COMMIT',
    };
    transaction.completedAt = new Date();

    const updated = await this.transactionRepository.save(transaction);

    this.logger.log(`Stuck funds committed: txn=${transactionId}, admin=${user.sub}`);

    return {
      success: true,
      message: 'Funds committed successfully',
      transaction: this.mapToStuckFundsResponse(updated),
    };
  }

  /**
   * POST /api/v1/admin/reconciliation/stuck-funds/:transactionId/verify
   * Re-verify transaction status with provider without taking action
   */
  @Post(':transactionId/verify')
  @Roles('admin', 'INTERNAL')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Re-verify stuck transaction status with provider' })
  @ApiParam({ name: 'transactionId', description: 'Transaction ID' })
  @ApiResponse({ status: 200, description: 'Verification result returned' })
  @ApiResponse({ status: 404, description: 'Transaction not found' })
  async verifyWithProvider(
    @Param('transactionId') transactionId: string,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const transaction = await this.transactionRepository.findOne({
      where: { id: transactionId, tenantId },
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction ${transactionId} not found`);
    }

    this.logger.log(
      `Admin ${user.sub} verifying stuck transaction: txn=${transactionId}, tenant=${tenantId}`,
    );

    // Return current known state; StuckFundsService (when available) will
    // provide deeper provider-side verification
    return {
      transactionId: transaction.id,
      ourStatus: transaction.status,
      providerTransactionId: transaction.externalTransactionId,
      amount: transaction.amount,
      currency: transaction.currency,
      createdAt: transaction.createdAt,
      lastUpdatedAt: transaction.updatedAt,
      metadata: transaction.metadata,
      message: 'Current transaction state retrieved. Provider-side verification available when StuckFundsService is integrated.',
    };
  }

  // ===== Private Helpers =====

  private async findStuckTransaction(transactionId: string, tenantId: string): Promise<Transaction> {
    const transaction = await this.transactionRepository.findOne({
      where: { id: transactionId, tenantId },
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction ${transactionId} not found`);
    }

    if (
      !StuckFundsAdminController.STUCK_STATUSES.includes(transaction.status)
    ) {
      throw new BadRequestException(
        `Transaction ${transactionId} is not in a stuck state (current status: ${transaction.status})`,
      );
    }

    return transaction;
  }

  private extractWalletId(transaction: Transaction): string {
    // Wallet ID may be stored in payment details or metadata
    const walletId =
      transaction.paymentDetails?.walletId ||
      transaction.metadata?.walletId;

    if (!walletId) {
      throw new BadRequestException(
        `Cannot determine wallet ID for transaction ${transaction.id}. Check paymentDetails or metadata.`,
      );
    }

    return walletId;
  }

  private mapToStuckFundsResponse(tx: Transaction): StuckFundsResponseDto {
    const stuckSince = tx.createdAt;
    const isResolved = [TransactionStatus.SUCCESS, TransactionStatus.CANCELLED].includes(tx.status);
    const ageHours = Math.round(
      (Date.now() - new Date(stuckSince).getTime()) / (1000 * 60 * 60),
    );

    let recommendedAction = 'investigate';
    if (ageHours > 24) {
      recommendedAction = 'release';
    } else if (ageHours > 12) {
      recommendedAction = 'verify_with_provider';
    }

    return {
      transactionId: tx.id,
      id: tx.id,
      walletId: tx.paymentDetails?.walletId || tx.metadata?.walletId || 'unknown',
      playerId: tx.userId,
      playerName: tx.metadata?.playerUsername || tx.metadata?.playerName || null,
      amount: tx.amount,
      currency: tx.currency,
      type: (tx.type || 'unknown').toUpperCase(),
      provider: tx.paymentMethod || tx.metadata?.providerId || 'unknown',
      status: this.mapDisplayStatus(tx),
      ourStatus: tx.status,
      providerStatus: tx.metadata?.providerStatus || 'unknown',
      ageHours,
      stuckSince,
      recommendedAction: isResolved ? 'none' : recommendedAction,
      resolvedAt: isResolved ? tx.completedAt : undefined,
      resolvedBy: tx.metadata?.releasedBy || tx.metadata?.committedBy || undefined,
      metadata: tx.metadata,
    };
  }

  private mapDisplayStatus(tx: Transaction): string {
    if (
      [TransactionStatus.PENDING, TransactionStatus.AUTHORIZED, TransactionStatus.PROCESSING].includes(tx.status)
    ) {
      return 'STUCK';
    }
    if (tx.status === TransactionStatus.CANCELLED && tx.metadata?.fundsReleased) {
      return 'RELEASED';
    }
    if (tx.status === TransactionStatus.SUCCESS && tx.metadata?.fundsCommitted) {
      return 'COMMITTED';
    }
    return tx.status.toUpperCase();
  }
}
