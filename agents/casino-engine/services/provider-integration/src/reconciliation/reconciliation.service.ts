import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { GameRoundEntity } from './game-round.entity';
import { AdapterService } from '../adapter/adapter.service';
import {
  ReconciliationResult,
  RoundDiscrepancy,
  DateRange,
  ProviderRound,
  ReconciliationStats,
  ReconciliationAlert
} from './dto/reconciliation.dto';
import { AuditLogger } from './audit/audit-events';

@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    @InjectRepository(GameRoundEntity)
    private readonly gameRoundRepository: Repository<GameRoundEntity>,
    private readonly adapterService: AdapterService
  ) {}

  /**
   * Reconcile game rounds with provider for a given date range
   */
  async reconcileRounds(
    providerId: string,
    dateRange: DateRange
  ): Promise<ReconciliationResult> {
    this.logger.log(
      `Starting reconciliation for provider ${providerId} from ${dateRange.startDate} to ${dateRange.endDate}`
    );

    // Audit: Reconciliation started
    AuditLogger.logReconciliationStarted(providerId, dateRange);

    const startDate = new Date(dateRange.startDate);
    const endDate = new Date(dateRange.endDate);

    // Fetch our rounds from database
    const ourRounds = await this.fetchOurRounds(providerId, startDate, endDate);

    // Fetch provider rounds via adapter
    const providerRounds = await this.fetchProviderRounds(providerId, startDate, endDate);

    // Compare and identify discrepancies
    const result = await this.compareRounds(
      providerId,
      dateRange,
      ourRounds,
      providerRounds
    );

    this.logger.log(
      `Reconciliation complete: matched=${result.matched}, discrepancies=${result.discrepancies.length}`
    );

    // Audit: Reconciliation completed
    AuditLogger.logReconciliationCompleted(providerId, {
      matched: result.matched,
      discrepancies: result.discrepancies.length,
      ourRounds: result.ourRounds,
      providerRounds: result.providerRounds
    });

    return result;
  }

  /**
   * Fetch our rounds from the database
   */
  private async fetchOurRounds(
    providerId: string,
    startDate: Date,
    endDate: Date
  ): Promise<GameRoundEntity[]> {
    return this.gameRoundRepository.find({
      where: {
        providerId,
        startedAt: Between(startDate, endDate)
      },
      order: {
        startedAt: 'ASC'
      }
    });
  }

  /**
   * Fetch provider rounds via adapter
   */
  private async fetchProviderRounds(
    providerId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ProviderRound[]> {
    try {
      const adapter = await this.adapterService.getAdapter(providerId);

      // Call provider-specific reconciliation endpoint
      if (typeof adapter['getRoundHistory'] === 'function') {
        return await adapter['getRoundHistory'](startDate, endDate);
      }

      this.logger.warn(
        `Provider ${providerId} does not support round history API`
      );
      return [];
    } catch (error) {
      this.logger.error(
        `Failed to fetch provider rounds for ${providerId}: ${error.message}`,
        error.stack
      );
      throw error;
    }
  }

  /**
   * Compare our rounds with provider rounds
   */
  private async compareRounds(
    providerId: string,
    dateRange: DateRange,
    ourRounds: GameRoundEntity[],
    providerRounds: ProviderRound[]
  ): Promise<ReconciliationResult> {
    const result: ReconciliationResult = {
      providerId,
      dateRange,
      ourRounds: ourRounds.length,
      providerRounds: providerRounds.length,
      matched: 0,
      discrepancies: [],
      totalBetOurs: 0,
      totalBetProvider: 0,
      totalWinOurs: 0,
      totalWinProvider: 0,
      reconciliationDate: new Date()
    };

    // Create lookup maps
    const ourRoundsMap = new Map<string, GameRoundEntity>();
    const providerRoundsMap = new Map<string, ProviderRound>();

    // Build our rounds map and calculate totals
    for (const round of ourRounds) {
      ourRoundsMap.set(round.roundId, round);
      result.totalBetOurs += Number(round.totalBet);
      result.totalWinOurs += Number(round.totalWin);
    }

    // Build provider rounds map and calculate totals
    for (const round of providerRounds) {
      providerRoundsMap.set(round.roundId, round);
      result.totalBetProvider += Number(round.totalBet);
      result.totalWinProvider += Number(round.totalWin);
    }

    // Compare rounds
    const allRoundIds = new Set([
      ...ourRoundsMap.keys(),
      ...providerRoundsMap.keys()
    ]);

    for (const roundId of allRoundIds) {
      const ourRound = ourRoundsMap.get(roundId);
      const providerRound = providerRoundsMap.get(roundId);

      if (!ourRound && providerRound) {
        // Missing in our system
        const discrepancy = {
          roundId,
          type: 'missing_ours' as const,
          providerAmount: providerRound.totalBet,
          details: `Round exists in provider but not in our system. Bet: ${providerRound.totalBet}, Win: ${providerRound.totalWin}`
        };
        result.discrepancies.push(discrepancy);

        // Audit: Log discrepancy
        AuditLogger.logDiscrepancy(providerId, roundId, discrepancy);
      } else if (ourRound && !providerRound) {
        // Missing in provider
        const discrepancy = {
          roundId,
          type: 'missing_provider' as const,
          ourAmount: Number(ourRound.totalBet),
          details: `Round exists in our system but not in provider. Bet: ${ourRound.totalBet}, Win: ${ourRound.totalWin}`
        };
        result.discrepancies.push(discrepancy);

        // Audit: Log discrepancy
        AuditLogger.logDiscrepancy(providerId, roundId, discrepancy);
      } else if (ourRound && providerRound) {
        // Both exist, check for amount mismatches
        const betMatch = Math.abs(Number(ourRound.totalBet) - providerRound.totalBet) < 0.01;
        const winMatch = Math.abs(Number(ourRound.totalWin) - providerRound.totalWin) < 0.01;

        if (!betMatch || !winMatch) {
          const discrepancy = {
            roundId,
            type: 'amount_mismatch' as const,
            ourAmount: Number(ourRound.totalBet),
            providerAmount: providerRound.totalBet,
            details: `Amount mismatch - Our bet: ${ourRound.totalBet}, Provider bet: ${providerRound.totalBet}, Our win: ${ourRound.totalWin}, Provider win: ${providerRound.totalWin}`
          };
          result.discrepancies.push(discrepancy);

          // Audit: Log discrepancy
          AuditLogger.logDiscrepancy(providerId, roundId, discrepancy);
        } else {
          // Match found
          result.matched++;

          // Mark as reconciled
          await this.markAsReconciled(ourRound.id);
        }
      }
    }

    return result;
  }

  /**
   * Mark a round as reconciled
   */
  private async markAsReconciled(roundId: string): Promise<void> {
    await this.gameRoundRepository.update(roundId, {
      reconciled: true,
      reconciledAt: new Date()
    });
  }

  /**
   * Get reconciliation statistics
   */
  async getReconciliationStats(
    providerId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ReconciliationStats> {
    const totalRounds = await this.gameRoundRepository.count({
      where: {
        providerId,
        startedAt: Between(startDate, endDate)
      }
    });

    const reconciledRounds = await this.gameRoundRepository.count({
      where: {
        providerId,
        startedAt: Between(startDate, endDate),
        reconciled: true
      }
    });

    const unreconciledRounds = totalRounds - reconciledRounds;
    const reconciliationRate = totalRounds > 0 ? (reconciledRounds / totalRounds) * 100 : 0;

    // Get last reconciliation date
    const lastReconciled = await this.gameRoundRepository.findOne({
      where: {
        providerId,
        reconciled: true
      },
      order: {
        reconciledAt: 'DESC'
      }
    });

    return {
      totalRounds,
      reconciledRounds,
      unreconciledRounds,
      reconciliationRate: Math.round(reconciliationRate * 100) / 100,
      lastReconciliation: lastReconciled?.reconciledAt
    };
  }

  /**
   * Generate alert if discrepancies exceed threshold
   */
  async generateAlert(
    result: ReconciliationResult,
    thresholds: {
      discrepancyCount: number;
      amountDifference: number;
    }
  ): Promise<ReconciliationAlert | null> {
    const totalAmountDifference = Math.abs(
      result.totalBetOurs - result.totalBetProvider
    ) + Math.abs(
      result.totalWinOurs - result.totalWinProvider
    );

    if (
      result.discrepancies.length >= thresholds.discrepancyCount ||
      totalAmountDifference >= thresholds.amountDifference
    ) {
      let severity: 'low' | 'medium' | 'high' | 'critical' = 'low';

      if (totalAmountDifference >= thresholds.amountDifference * 10) {
        severity = 'critical';
      } else if (totalAmountDifference >= thresholds.amountDifference * 5) {
        severity = 'high';
      } else if (totalAmountDifference >= thresholds.amountDifference * 2) {
        severity = 'medium';
      }

      return {
        severity,
        message: `Reconciliation alert: ${result.discrepancies.length} discrepancies found with total amount difference of ${totalAmountDifference.toFixed(2)}`,
        discrepancyCount: result.discrepancies.length,
        totalAmountDifference,
        providerId: result.providerId,
        dateRange: result.dateRange
      };
    }

    return null;
  }

  /**
   * Get unreconciled rounds
   */
  async getUnreconciledRounds(
    providerId: string,
    limit: number = 100
  ): Promise<GameRoundEntity[]> {
    return this.gameRoundRepository.find({
      where: {
        providerId,
        reconciled: false
      },
      order: {
        startedAt: 'ASC'
      },
      take: limit
    });
  }

  /**
   * Manually mark round as reconciled
   */
  async manuallyReconcile(
    roundId: string,
    notes: string
  ): Promise<void> {
    const round = await this.gameRoundRepository.findOne({
      where: { roundId }
    });

    if (!round) {
      throw new NotFoundException(`Round ${roundId} not found`);
    }

    round.reconciled = true;
    round.reconciledAt = new Date();
    round.metadata = {
      ...round.metadata,
      manualReconciliation: {
        at: new Date().toISOString(),
        notes
      }
    };

    await this.gameRoundRepository.save(round);

    // Audit: Manual reconciliation
    AuditLogger.logManualReconciliation(roundId, round.providerId, notes);

    this.logger.log(`Manually reconciled round ${roundId}: ${notes}`);
  }

  /**
   * Create or update a game round
   */
  async createOrUpdateRound(
    roundData: Partial<GameRoundEntity>
  ): Promise<GameRoundEntity> {
    const existing = await this.gameRoundRepository.findOne({
      where: {
        roundId: roundData.roundId,
        providerId: roundData.providerId
      }
    });

    if (existing) {
      // Update existing round
      Object.assign(existing, roundData);
      return this.gameRoundRepository.save(existing);
    }

    // Create new round
    const round = this.gameRoundRepository.create(roundData);
    const saved = await this.gameRoundRepository.save(round);

    // Audit: Round created
    if (saved.roundId && saved.providerId && saved.playerId && saved.tenantId) {
      AuditLogger.logRoundCreated(
        saved.roundId,
        saved.providerId,
        saved.playerId,
        saved.tenantId,
        Number(saved.totalBet)
      );
    }

    return saved;
  }

  /**
   * Close a round
   */
  async closeRound(
    roundId: string,
    providerId: string
  ): Promise<GameRoundEntity> {
    const round = await this.gameRoundRepository.findOne({
      where: { roundId, providerId }
    });

    if (!round) {
      throw new NotFoundException(`Round ${roundId} not found`);
    }

    round.status = 'closed';
    round.endedAt = new Date();
    round.netResult = Number(round.totalWin) - Number(round.totalBet);

    const saved = await this.gameRoundRepository.save(round);

    // Audit: Round closed
    AuditLogger.logRoundClosed(
      saved.roundId,
      saved.providerId,
      saved.playerId,
      saved.tenantId,
      Number(saved.totalBet),
      Number(saved.totalWin)
    );

    return saved;
  }
}
