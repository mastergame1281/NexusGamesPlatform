import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { Transaction, TransactionType, TransactionStatus } from '../../transaction/entities/transaction.entity';
import { GameRound, GameRoundStatus } from '../../betting/entities/game-round.entity';
import { Session, SessionStatus } from '../../session/entities/session.entity';
import { Player } from '../../player/entities/player.entity';
import { Wallet, WalletType } from '../../wallet/entities/wallet.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/entities/audit-log.entity';
import {
  ActivityStatementDto,
  DateRangeDto,
  TransactionSummaryDto,
  GameActivitySummaryDto,
  BonusSummaryDto,
  ActivityStatementSummaryDto,
} from '../dto/activity-statement.dto';

const MAX_DATE_RANGE_DAYS = 365; // 12 months

@Injectable()
export class ActivityStatementService {
  private readonly logger = new Logger(ActivityStatementService.name);

  constructor(
    @InjectRepository(Transaction)
    private transactionRepo: Repository<Transaction>,
    @InjectRepository(GameRound)
    private gameRoundRepo: Repository<GameRound>,
    @InjectRepository(Session)
    private sessionRepo: Repository<Session>,
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
    @InjectRepository(Wallet)
    private walletRepo: Repository<Wallet>,
    private auditService: AuditService,
  ) {}

  async generateActivityStatement(
    playerId: string,
    tenantId: string,
    dateRange: DateRangeDto,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<ActivityStatementDto> {
    this.logger.log(`Generating activity statement for player ${playerId}, tenant ${tenantId}`);

    // Validate player exists and belongs to tenant
    const player = await this.playerRepo.findOne({ where: { id: playerId } });
    if (!player) {
      throw new NotFoundException(`Player ${playerId} not found`);
    }
    if (player.tenantId !== tenantId) {
      throw new BadRequestException(`Player ${playerId} does not belong to tenant ${tenantId}`);
    }

    // Validate date range
    this.validateDateRange(dateRange);

    const fromDate = new Date(dateRange.from);
    const toDate = new Date(dateRange.to);

    // Get player's wallets (for tenant isolation)
    const wallets = await this.walletRepo.find({
      where: { playerId },
    });
    const walletIds = wallets.map((w) => w.id);

    if (walletIds.length === 0) {
      this.logger.warn(`No wallets found for player ${playerId}`);
      // Return empty statement
      return this.createEmptyStatement(playerId, tenantId, dateRange);
    }

    // Fetch deposits
    const deposits = await this.fetchDeposits(walletIds, fromDate, toDate);

    // Fetch withdrawals
    const withdrawals = await this.fetchWithdrawals(walletIds, fromDate, toDate);

    // Fetch gaming activity
    const gamingActivity = await this.fetchGamingActivity(playerId, fromDate, toDate);

    // Fetch bonuses
    const bonuses = await this.fetchBonuses(walletIds, fromDate, toDate);

    // Calculate session time
    const totalSessionTime = await this.calculateSessionTime(playerId, fromDate, toDate);

    // Calculate summary
    const summary = this.calculateSummary(
      deposits,
      withdrawals,
      gamingActivity,
      totalSessionTime,
    );

    const statement: ActivityStatementDto = {
      playerId,
      tenantId,
      period: dateRange,
      generatedAt: new Date(),
      summary,
      deposits: deposits.map(this.mapTransactionToSummary),
      withdrawals: withdrawals.map(this.mapTransactionToSummary),
      gamingActivity: gamingActivity.map(this.mapGameRoundToSummary),
      bonuses: bonuses.map(this.mapBonusToSummary),
    };

    // Log audit event
    await this.auditService.log({
      tenantId,
      action: AuditAction.ACTIVITY_STATEMENT_GENERATED,
      entityType: 'ActivityStatement',
      entityId: playerId,
      playerId,
      metadata: {
        dateRange,
        summary,
      },
      ipAddress,
      userAgent,
      description: `Activity statement generated for period ${dateRange.from} to ${dateRange.to}`,
    });

    this.logger.log(`Activity statement generated successfully for player ${playerId}`);
    return statement;
  }

  private validateDateRange(dateRange: DateRangeDto): void {
    const from = new Date(dateRange.from);
    const to = new Date(dateRange.to);
    const now = new Date();

    if (isNaN(from.getTime()) || isNaN(to.getTime())) {
      throw new BadRequestException('Invalid date format');
    }

    if (from > to) {
      throw new BadRequestException('Start date must be before end date');
    }

    if (to > now) {
      throw new BadRequestException('End date cannot be in the future');
    }

    const diffInDays = Math.ceil((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
    if (diffInDays > MAX_DATE_RANGE_DAYS) {
      throw new BadRequestException(
        `Date range cannot exceed ${MAX_DATE_RANGE_DAYS} days (12 months)`,
      );
    }
  }

  private async fetchDeposits(
    walletIds: string[],
    fromDate: Date,
    toDate: Date,
  ): Promise<Transaction[]> {
    return this.transactionRepo.find({
      where: {
        walletId: In(walletIds),
        type: TransactionType.DEPOSIT,
        status: TransactionStatus.COMPLETED,
        createdAt: Between(fromDate, toDate),
      },
      order: { createdAt: 'DESC' },
    });
  }

  private async fetchWithdrawals(
    walletIds: string[],
    fromDate: Date,
    toDate: Date,
  ): Promise<Transaction[]> {
    return this.transactionRepo.find({
      where: {
        walletId: In(walletIds),
        type: TransactionType.WITHDRAWAL,
        status: TransactionStatus.COMPLETED,
        createdAt: Between(fromDate, toDate),
      },
      order: { createdAt: 'DESC' },
    });
  }

  private async fetchGamingActivity(
    playerId: string,
    fromDate: Date,
    toDate: Date,
  ): Promise<GameRound[]> {
    return this.gameRoundRepo.find({
      where: {
        playerId,
        status: GameRoundStatus.SETTLED,
        settledAt: Between(fromDate, toDate),
      },
      order: { settledAt: 'DESC' },
    });
  }

  private async fetchBonuses(
    walletIds: string[],
    fromDate: Date,
    toDate: Date,
  ): Promise<Transaction[]> {
    return this.transactionRepo.find({
      where: {
        walletId: In(walletIds),
        type: TransactionType.BONUS_AWARD,
        status: TransactionStatus.COMPLETED,
        createdAt: Between(fromDate, toDate),
      },
      order: { createdAt: 'DESC' },
    });
  }

  private async calculateSessionTime(
    playerId: string,
    fromDate: Date,
    toDate: Date,
  ): Promise<number> {
    // Get all sessions that overlap with the date range
    const sessions = await this.sessionRepo
      .createQueryBuilder('session')
      .where('session.playerId = :playerId', { playerId })
      .andWhere(
        '(session.createdAt BETWEEN :fromDate AND :toDate OR session.lastActivityAt BETWEEN :fromDate AND :toDate)',
        { fromDate, toDate },
      )
      .getMany();

    let totalMinutes = 0;

    for (const session of sessions) {
      // Calculate session duration within the date range
      const sessionStart = session.createdAt > fromDate ? session.createdAt : fromDate;
      const sessionEnd =
        session.lastActivityAt < toDate ? session.lastActivityAt : toDate;

      if (sessionEnd > sessionStart) {
        const durationMs = sessionEnd.getTime() - sessionStart.getTime();
        totalMinutes += Math.floor(durationMs / (1000 * 60));
      }
    }

    return totalMinutes;
  }

  private calculateSummary(
    deposits: Transaction[],
    withdrawals: Transaction[],
    gamingActivity: GameRound[],
    totalSessionTime: number,
  ): ActivityStatementSummaryDto {
    const totalDeposits = deposits.reduce((sum, t) => sum + Number(t.amount), 0);
    const totalWithdrawals = withdrawals.reduce((sum, t) => sum + Number(t.amount), 0);
    const totalWagered = gamingActivity.reduce(
      (sum, g) => sum + Number(g.totalBetAmount),
      0,
    );
    const totalWon = gamingActivity.reduce((sum, g) => sum + Number(g.totalWinAmount), 0);

    // Net position: deposits - withdrawals + won - wagered
    const netPosition = totalDeposits - totalWithdrawals + totalWon - totalWagered;

    return {
      totalDeposits,
      totalWithdrawals,
      totalWagered,
      totalWon,
      netPosition,
      totalSessionTime,
    };
  }

  private mapTransactionToSummary(transaction: Transaction): TransactionSummaryDto {
    return {
      id: transaction.id,
      type: transaction.type,
      amount: Number(transaction.amount),
      currency: transaction.currency,
      status: transaction.status,
      paymentMethod: transaction.paymentMethod,
      paymentProvider: transaction.paymentProvider,
      createdAt: transaction.createdAt,
    };
  }

  private mapGameRoundToSummary(gameRound: GameRound): GameActivitySummaryDto {
    return {
      id: gameRound.id,
      gameCode: gameRound.gameCode,
      gameName: gameRound.gameName || gameRound.gameCode,
      gameType: gameRound.gameType,
      provider: gameRound.provider,
      totalBetAmount: Number(gameRound.totalBetAmount),
      totalWinAmount: Number(gameRound.totalWinAmount),
      netResult: Number(gameRound.netResult),
      currency: gameRound.currency,
      isFreeRound: gameRound.isFreeRound,
      startedAt: gameRound.startedAt || gameRound.createdAt,
      settledAt: gameRound.settledAt,
    };
  }

  private mapBonusToSummary(transaction: Transaction): BonusSummaryDto {
    return {
      id: transaction.id,
      description: transaction.description || 'Bonus Award',
      amount: Number(transaction.amount),
      currency: transaction.currency,
      awardedAt: transaction.createdAt,
    };
  }

  private createEmptyStatement(
    playerId: string,
    tenantId: string,
    dateRange: DateRangeDto,
  ): ActivityStatementDto {
    return {
      playerId,
      tenantId,
      period: dateRange,
      generatedAt: new Date(),
      summary: {
        totalDeposits: 0,
        totalWithdrawals: 0,
        totalWagered: 0,
        totalWon: 0,
        netPosition: 0,
        totalSessionTime: 0,
      },
      deposits: [],
      withdrawals: [],
      gamingActivity: [],
      bonuses: [],
    };
  }
}
