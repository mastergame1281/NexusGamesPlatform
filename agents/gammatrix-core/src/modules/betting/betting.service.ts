import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { GameRound, GameRoundStatus, GameType } from './entities/game-round.entity';
import { Bet, BetAction, BetStatus } from './entities/bet.entity';
import { WalletService } from '../wallet/wallet.service';
import { TransactionType } from '../transaction/entities/transaction.entity';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';
import {
  PlaceBetDto,
  SettleRoundDto,
  GetRoundsQueryDto,
  PlaceBetResponseDto,
  GameRoundResponseDto,
  PaginatedRoundsResponseDto,
} from './dto/betting.dto';

@Injectable()
export class BettingService {
  private readonly logger = new Logger(BettingService.name);

  constructor(
    @InjectRepository(GameRound)
    private roundRepo: Repository<GameRound>,
    @InjectRepository(Bet)
    private betRepo: Repository<Bet>,
    private walletService: WalletService,
    private dataSource: DataSource,
    private kafkaService: KafkaService,
  ) {}

  /**
   * Place a bet (debit) or process a win/refund (credit)
   * Creates/updates game round and creates bet record atomically with wallet operation
   */
  async placeBet(dto: PlaceBetDto): Promise<PlaceBetResponseDto> {
    // Check for duplicate bet (idempotency)
    const existingBet = await this.betRepo.findOne({
      where: { provider: dto.provider, externalBetId: dto.externalBetId },
    });

    if (existingBet) {
      this.logger.warn(`Duplicate bet detected: ${dto.provider}/${dto.externalBetId}`);
      const round = await this.roundRepo.findOne({ where: { id: existingBet.roundId } });
      if (!round) {
        throw new NotFoundException(`Round not found for existing bet: ${existingBet.id}`);
      }
      return {
        success: true,
        bet: this.toBetResponse(existingBet),
        round: this.toRoundResponse(round),
        balanceBefore: existingBet.balanceBefore,
        balanceAfter: existingBet.balanceAfter,
      };
    }

    return this.dataSource.transaction(async (manager) => {
      // Find or create game round — pessimistic lock prevents concurrent BET/WIN
      // transactions from overwriting each other's round totals
      let round = await manager.findOne(GameRound, {
        where: { provider: dto.provider, externalRoundId: dto.externalRoundId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!round) {
        // Create new round
        round = manager.create(GameRound, {
          playerId: dto.playerId,
          provider: dto.provider,
          aggregator: dto.aggregator,
          externalRoundId: dto.externalRoundId,
          externalWagerCode: dto.externalWagerCode,
          gameCode: dto.gameCode,
          gameName: dto.gameName,
          gameType: dto.gameType || GameType.SLOT,
          productCode: dto.productCode,
          currency: dto.currency,
          status: GameRoundStatus.OPEN,
          isFreeRound: dto.isFreeRound || false,
          bonusId: dto.bonusId,
          channelCode: dto.channelCode,
          deviceType: dto.deviceType,
          ipAddress: dto.ipAddress,
          sessionId: dto.sessionId,
          providerData: dto.providerData,
          metadata: dto.metadata,
          startedAt: new Date(),
        });
        await manager.save(round);
        this.logger.log(`Created new round: ${round.id} for ${dto.provider}/${dto.externalRoundId}`);
      }

      // Compute balanceBefore from the lock-protected debit/credit result
      // to avoid race conditions with concurrent bets (e.g. Aviator dual-panel)
      let balanceBefore: number;
      let balanceAfter: number;
      let walletTransactionId: string | undefined = undefined;

      // Process wallet operation based on action
      if (this.isDebitAction(dto.action)) {
        // Debit wallet for bet — pass outer manager to share the transaction
        const updatedWallet = await this.walletService.debit(
          dto.walletId,
          dto.amount,
          this.mapActionToTransactionType(dto.action),
          {
            betId: dto.externalBetId,
            roundId: dto.externalRoundId,
            provider: dto.provider,
            gameCode: dto.gameCode,
            ...dto.metadata,
          },
          manager,
        );
        balanceAfter = updatedWallet.availableBalance;
        balanceBefore = balanceAfter + dto.amount;

        // Update round totals
        round.totalBetAmount = Number(round.totalBetAmount) + dto.amount;
        round.netResult = Number(round.totalWinAmount) - Number(round.totalBetAmount);
      } else {
        // Credit wallet for win/refund/bonus — pass outer manager to share the transaction
        const updatedWallet = await this.walletService.credit(
          dto.walletId,
          dto.amount,
          this.mapActionToTransactionType(dto.action),
          {
            betId: dto.externalBetId,
            roundId: dto.externalRoundId,
            provider: dto.provider,
            gameCode: dto.gameCode,
            ...dto.metadata,
          },
          manager,
        );
        balanceAfter = updatedWallet.availableBalance;
        balanceBefore = balanceAfter - dto.amount;

        // Update round totals based on action
        if (dto.action === BetAction.WIN || dto.action === BetAction.BONUS) {
          round.totalWinAmount = Number(round.totalWinAmount) + dto.amount;
        } else if (dto.action === BetAction.TIP) {
          round.totalTipAmount = Number(round.totalTipAmount) + dto.amount;
        } else if (dto.action === BetAction.JACKPOT) {
          round.totalJackpotAmount = Number(round.totalJackpotAmount) + dto.amount;
          round.totalWinAmount = Number(round.totalWinAmount) + dto.amount;
        }
        round.netResult = Number(round.totalWinAmount) - Number(round.totalBetAmount);
      }

      // Update round status if settled
      if (dto.wagerStatus === 'SETTLED') {
        round.status = GameRoundStatus.SETTLED;
        round.settledAt = new Date();
      } else if (dto.wagerStatus === 'VOID' || dto.wagerStatus === 'CANCEL') {
        round.status = GameRoundStatus.CANCELLED;
        round.settledAt = new Date();
      } else if (dto.wagerStatus === 'REFUND') {
        round.status = GameRoundStatus.REFUNDED;
        round.settledAt = new Date();
      }

      // Update valid bet amount if provided
      if (dto.providerData?.validBetAmount) {
        round.validBetAmount = dto.providerData.validBetAmount;
      }

      await manager.save(round);

      // Create bet record
      const bet = manager.create(Bet, {
        roundId: round.id,
        playerId: dto.playerId,
        walletId: dto.walletId,
        provider: dto.provider,
        externalBetId: dto.externalBetId,
        externalWagerCode: dto.externalWagerCode,
        action: dto.action,
        amount: dto.amount,
        balanceBefore,
        balanceAfter,
        currency: dto.currency,
        status: BetStatus.COMPLETED,
        walletTransactionId,
        gameCode: dto.gameCode,
        wagerStatus: dto.wagerStatus,
        wagerType: dto.wagerType,
        providerData: dto.providerData,
        metadata: dto.metadata,
        processedAt: new Date(),
      });
      await manager.save(bet);

      this.logger.log(
        `Bet processed: ${dto.action} ${dto.amount} ${dto.currency} for round ${round.id}`,
      );

      // Publish Kafka events
      this.publishBetEvent(dto, bet, round, balanceBefore, balanceAfter);

      return {
        success: true,
        bet: this.toBetResponse(bet),
        round: this.toRoundResponse(round),
        balanceBefore,
        balanceAfter,
      };
    });
  }

  /**
   * Settle a game round
   * Wrapped in a transaction with pessimistic lock to prevent concurrent settlement races.
   * Re-aggregates totalBetAmount and totalWinAmount from the bets table before saving
   * to ensure correctness even when placeBet incremental updates raced.
   */
  async settleRound(dto: SettleRoundDto): Promise<GameRoundResponseDto> {
    return this.dataSource.transaction(async (manager) => {
      const round = await manager.findOne(GameRound, {
        where: [
          { id: dto.roundId },
          { provider: dto.provider, externalRoundId: dto.roundId },
        ],
        lock: { mode: 'pessimistic_write' },
      });

      if (!round) {
        throw new NotFoundException(`Round not found: ${dto.roundId}`);
      }

      if (round.status !== GameRoundStatus.OPEN) {
        this.logger.warn(`Round ${round.id} already settled with status ${round.status}`);
        return this.toRoundResponse(round);
      }

      // Re-aggregate totals from the bets table to get authoritative values.
      // This corrects any drift caused by concurrent placeBet incremental updates.
      const aggregation = await manager
        .createQueryBuilder(Bet, 'bet')
        .select(
          "COALESCE(SUM(CASE WHEN bet.action IN ('BET','TIP') THEN bet.amount ELSE 0 END), 0)",
          'totalBet',
        )
        .addSelect(
          "COALESCE(SUM(CASE WHEN bet.action = 'WIN' THEN bet.amount ELSE 0 END), 0)",
          'totalWin',
        )
        .where('bet.roundId = :roundId', { roundId: round.id })
        .getRawOne();

      const reAggTotalBet = parseFloat(aggregation.totalBet);
      const reAggTotalWin = parseFloat(aggregation.totalWin);

      const storedTotalBet = Number(round.totalBetAmount);
      const storedTotalWin = Number(round.totalWinAmount);

      if (
        Math.abs(reAggTotalBet - storedTotalBet) > 0.001 ||
        Math.abs(reAggTotalWin - storedTotalWin) > 0.001
      ) {
        this.logger.warn(
          `Round ${round.id} totals drift detected — stored: bet=${storedTotalBet} win=${storedTotalWin}, ` +
            `re-aggregated: bet=${reAggTotalBet} win=${reAggTotalWin}. Using re-aggregated values.`,
        );
      }

      // Use re-aggregated values as the authoritative base
      round.totalBetAmount = reAggTotalBet;
      round.totalWinAmount = reAggTotalWin;

      // Apply DTO overrides AFTER re-aggregation
      if (dto.totalWinAmount !== undefined) {
        round.totalWinAmount = dto.totalWinAmount;
      }
      if (dto.validBetAmount !== undefined) {
        round.validBetAmount = dto.validBetAmount;
      }
      if (dto.tipAmount !== undefined) {
        round.totalTipAmount = dto.tipAmount;
      }
      if (dto.jackpotAmount !== undefined) {
        round.totalJackpotAmount = dto.jackpotAmount;
      }

      round.netResult = Number(round.totalWinAmount) - Number(round.totalBetAmount);
      round.status = dto.status;
      round.settledAt = new Date();

      if (dto.providerData) {
        round.providerData = { ...round.providerData, ...dto.providerData };
      }

      await manager.save(round);

      this.logger.log(`Round ${round.id} settled with status ${dto.status}`);

      // Publish round settled event with authoritative re-aggregated totals
      this.kafkaService
        .publish(
          KafkaTopics.ROUND_SETTLED,
          {
            roundId: round.id,
            playerId: round.playerId,
            provider: round.provider,
            gameCode: round.gameCode,
            totalBetAmount: Number(round.totalBetAmount),
            totalWinAmount: Number(round.totalWinAmount),
            netResult: Number(round.netResult),
            validBetAmount: round.validBetAmount,
            currency: round.currency,
            status: round.status,
          },
          round.playerId,
        )
        .catch((err) => this.logger.error(`Kafka publish failed: ${err.message}`));

      return this.toRoundResponse(round);
    });
  }

  /**
   * Get round by ID
   */
  async getRound(roundId: string): Promise<GameRoundResponseDto> {
    const round = await this.roundRepo.findOne({
      where: { id: roundId },
      relations: ['bets'],
    });

    if (!round) {
      throw new NotFoundException(`Round not found: ${roundId}`);
    }

    return this.toRoundResponse(round);
  }

  /**
   * Get round by external ID
   */
  async getRoundByExternalId(
    provider: string,
    externalRoundId: string,
  ): Promise<GameRoundResponseDto | null> {
    const round = await this.roundRepo.findOne({
      where: { provider, externalRoundId },
      relations: ['bets'],
    });

    return round ? this.toRoundResponse(round) : null;
  }

  /**
   * Get rounds with pagination and filters
   */
  async getRounds(query: GetRoundsQueryDto): Promise<PaginatedRoundsResponseDto> {
    const pageSize = Math.min(query.limit || query.pageSize || 20, 100);
    // Support both 0-based (page=0) and 1-based (page=1) pagination
    const rawPage = query.page ?? 1;
    const page = rawPage === 0 ? 1 : rawPage;

    const where: any = {};

    if (query.playerId) {
      where.playerId = query.playerId;
    }
    if (query.provider) {
      where.provider = query.provider;
    }
    if (query.gameCode) {
      where.gameCode = query.gameCode;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.startDate && query.endDate) {
      where.createdAt = Between(new Date(query.startDate), new Date(query.endDate));
    } else if (query.startDate) {
      where.createdAt = MoreThanOrEqual(new Date(query.startDate));
    } else if (query.endDate) {
      where.createdAt = LessThanOrEqual(new Date(query.endDate));
    }

    const [rounds, total] = await this.roundRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      data: rounds.map((r) => this.toRoundResponse(r)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /**
   * Get bets for a round
   */
  async getBetsForRound(roundId: string): Promise<Bet[]> {
    return this.betRepo.find({
      where: { roundId },
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Get player betting statistics
   */
  async getPlayerStats(
    playerId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<{
    totalRounds: number;
    totalBets: number;
    totalBetAmount: number;
    totalWinAmount: number;
    netResult: number;
    byProvider: Record<string, { rounds: number; betAmount: number; winAmount: number }>;
    byGameType: Record<string, { rounds: number; betAmount: number; winAmount: number }>;
  }> {
    // Aggregate totals via DB query instead of loading all rounds into memory
    const aggregateQb = this.roundRepo.createQueryBuilder('round')
      .select('COUNT(*)', 'totalRounds')
      .addSelect('COALESCE(SUM(round.totalBetAmount), 0)', 'totalBet')
      .addSelect('COALESCE(SUM(round.totalWinAmount), 0)', 'totalWin')
      .addSelect('COALESCE(SUM(round.netResult), 0)', 'netResult')
      .where('round.playerId = :playerId', { playerId });

    if (startDate && endDate) {
      aggregateQb.andWhere('round.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate });
    }

    const aggregate = await aggregateQb.getRawOne();

    // Per-provider breakdown
    const providerQb = this.roundRepo.createQueryBuilder('round')
      .select('round.provider', 'provider')
      .addSelect('COUNT(*)', 'rounds')
      .addSelect('COALESCE(SUM(round.totalBetAmount), 0)', 'betAmount')
      .addSelect('COALESCE(SUM(round.totalWinAmount), 0)', 'winAmount')
      .where('round.playerId = :playerId', { playerId })
      .groupBy('round.provider');

    if (startDate && endDate) {
      providerQb.andWhere('round.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate });
    }

    const providerRows = await providerQb.getRawMany();

    // Per-gameType breakdown
    const gameTypeQb = this.roundRepo.createQueryBuilder('round')
      .select('round.gameType', 'gameType')
      .addSelect('COUNT(*)', 'rounds')
      .addSelect('COALESCE(SUM(round.totalBetAmount), 0)', 'betAmount')
      .addSelect('COALESCE(SUM(round.totalWinAmount), 0)', 'winAmount')
      .where('round.playerId = :playerId', { playerId })
      .groupBy('round.gameType');

    if (startDate && endDate) {
      gameTypeQb.andWhere('round.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate });
    }

    const gameTypeRows = await gameTypeQb.getRawMany();

    const betCount = await this.betRepo.count({ where: { playerId } });

    const byProvider: Record<string, { rounds: number; betAmount: number; winAmount: number }> = {};
    for (const row of providerRows) {
      byProvider[row.provider] = {
        rounds: parseInt(row.rounds, 10),
        betAmount: parseFloat(row.betAmount),
        winAmount: parseFloat(row.winAmount),
      };
    }

    const byGameType: Record<string, { rounds: number; betAmount: number; winAmount: number }> = {};
    for (const row of gameTypeRows) {
      byGameType[row.gameType] = {
        rounds: parseInt(row.rounds, 10),
        betAmount: parseFloat(row.betAmount),
        winAmount: parseFloat(row.winAmount),
      };
    }

    const stats = {
      totalRounds: parseInt(aggregate.totalRounds, 10),
      totalBets: betCount,
      totalBetAmount: parseFloat(aggregate.totalBet),
      totalWinAmount: parseFloat(aggregate.totalWin),
      netResult: parseFloat(aggregate.netResult),
      byProvider,
      byGameType,
    };

    return stats;
  }

  // ============ Private Helper Methods ============

  private isDebitAction(action: BetAction): boolean {
    return action === BetAction.BET || action === BetAction.TIP;
  }

  private mapActionToTransactionType(action: BetAction): TransactionType {
    const mapping: Record<BetAction, TransactionType> = {
      [BetAction.BET]: TransactionType.BET,
      [BetAction.WIN]: TransactionType.WIN,
      [BetAction.REFUND]: TransactionType.REFUND,
      [BetAction.ROLLBACK]: TransactionType.REFUND,
      [BetAction.TIP]: TransactionType.FEE,
      [BetAction.BONUS]: TransactionType.BONUS_AWARD,
      [BetAction.JACKPOT]: TransactionType.WIN,
      [BetAction.CANCEL]: TransactionType.REFUND,
      [BetAction.VOID]: TransactionType.REFUND,
    };
    return mapping[action] || TransactionType.ADJUSTMENT;
  }

  private publishBetEvent(
    dto: PlaceBetDto,
    bet: Bet,
    round: GameRound,
    balanceBefore: number,
    balanceAfter: number,
  ): void {
    const topic =
      dto.action === BetAction.BET
        ? KafkaTopics.BET_PLACED
        : dto.action === BetAction.WIN
        ? KafkaTopics.BET_WON
        : KafkaTopics.BET_REFUNDED;

    this.kafkaService
      .publish(
        topic,
        {
          betId: bet.id,
          roundId: round.id,
          playerId: dto.playerId,
          provider: dto.provider,
          aggregator: dto.aggregator,
          gameCode: dto.gameCode,
          action: dto.action,
          amount: dto.amount,
          currency: dto.currency,
          balanceBefore,
          balanceAfter,
          roundTotalBet: round.totalBetAmount,
          roundTotalWin: round.totalWinAmount,
          roundNetResult: round.netResult,
        },
        dto.playerId,
      )
      .catch((err) => this.logger.error(`Kafka publish failed: ${err.message}`));
  }

  private toBetResponse(bet: Bet): any {
    return {
      id: bet.id,
      roundId: bet.roundId,
      playerId: bet.playerId,
      provider: bet.provider,
      externalBetId: bet.externalBetId,
      action: bet.action,
      amount: Number(bet.amount),
      balanceBefore: Number(bet.balanceBefore),
      balanceAfter: Number(bet.balanceAfter),
      currency: bet.currency,
      status: bet.status,
      walletTransactionId: bet.walletTransactionId,
      createdAt: bet.createdAt,
    };
  }

  private toRoundResponse(round: GameRound): GameRoundResponseDto {
    return {
      id: round.id,
      playerId: round.playerId,
      provider: round.provider,
      aggregator: round.aggregator,
      externalRoundId: round.externalRoundId,
      gameCode: round.gameCode,
      gameName: round.gameName,
      gameType: round.gameType,
      totalBetAmount: Number(round.totalBetAmount),
      validBetAmount: Number(round.validBetAmount),
      totalWinAmount: Number(round.totalWinAmount),
      netResult: Number(round.netResult),
      currency: round.currency,
      status: round.status,
      isFreeRound: round.isFreeRound,
      startedAt: round.startedAt,
      settledAt: round.settledAt,
      createdAt: round.createdAt,
      bets: round.bets?.map((b) => this.toBetResponse(b)),
    };
  }
}
