import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { WageringTransaction } from './entities/wagering-transaction.entity';
import { PlayerBonus, PlayerBonusStatus } from '../bonus/entities/player-bonus.entity';
import { Bonus } from '../bonus/entities/bonus.entity';
import { BonusAuditService } from '../audit/audit.service';
import { BonusAuditAction, AuditLevel } from '../audit/entities/audit-log.entity';

interface ReconciliationResult {
  playerBonusId: string;
  playerId: string;
  tenantId: string;
  bonusId: string;
  recordedWagering: number;
  calculatedWagering: number;
  discrepancy: number;
  discrepancyPercent: number;
  corrected: boolean;
}

@Injectable()
export class WageringReconciliationService {
  private readonly logger = new Logger(WageringReconciliationService.name);
  private readonly discrepancyThreshold: number;
  private readonly autoCorrect: boolean;

  constructor(
    @InjectRepository(PlayerBonus)
    private readonly playerBonusRepo: Repository<PlayerBonus>,
    @InjectRepository(WageringTransaction)
    private readonly transactionRepo: Repository<WageringTransaction>,
    @InjectRepository(Bonus)
    private readonly bonusRepo: Repository<Bonus>,
    private readonly auditService: BonusAuditService,
    private readonly config: ConfigService,
  ) {
    this.discrepancyThreshold = parseFloat(this.config.get('RECONCILIATION_THRESHOLD_PERCENT', '5'));
    this.autoCorrect = this.config.get('RECONCILIATION_AUTO_CORRECT', 'false') === 'true';
  }

  /**
   * Run reconciliation every 4 hours
   * Compares sum of wagering_transactions against player_bonuses.wageringCompleted
   */
  @Cron('0 0 */4 * * *')
  async reconcile(): Promise<ReconciliationResult[]> {
    this.logger.log('Starting wagering reconciliation job');
    const startTime = Date.now();

    const activeBonuses = await this.playerBonusRepo.find({
      where: {
        status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
      },
    });

    if (!activeBonuses.length) {
      this.logger.log('No active/wagering bonuses to reconcile');
      return [];
    }

    this.logger.log(`Reconciling ${activeBonuses.length} active/wagering bonuses`);
    const discrepancies: ReconciliationResult[] = [];

    for (const bonus of activeBonuses) {
      try {
        const result = await this.reconcileBonus(bonus);
        if (result) {
          discrepancies.push(result);
        }
      } catch (error) {
        this.logger.error(
          `Error reconciling bonus ${bonus.id}: ${(error as Error).message}`,
        );
      }
    }

    const elapsed = Date.now() - startTime;
    this.logger.log(
      `Reconciliation complete: ${activeBonuses.length} bonuses checked, ` +
      `${discrepancies.length} discrepancies found (${elapsed}ms)`,
    );

    if (discrepancies.length > 0) {
      await this.auditService.log({
        tenantId: 'system',
        action: BonusAuditAction.CLEANUP_EXECUTED,
        level: AuditLevel.WARNING,
        description: `Wagering reconciliation found ${discrepancies.length} discrepancies`,
        metadata: {
          totalChecked: activeBonuses.length,
          discrepancies: discrepancies.map((d) => ({
            playerBonusId: d.playerBonusId,
            playerId: d.playerId,
            discrepancy: d.discrepancy,
            discrepancyPercent: d.discrepancyPercent,
            corrected: d.corrected,
          })),
          elapsedMs: elapsed,
        },
      });
    }

    return discrepancies;
  }

  private async reconcileBonus(bonus: PlayerBonus): Promise<ReconciliationResult | null> {
    // Sum all wagering contributions from transactions for this bonus
    const result = await this.transactionRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.wageringContribution), 0)', 'totalWagering')
      .where('t.playerBonusId = :id', { id: bonus.id })
      .getRawOne();

    const calculatedWagering = parseFloat(result?.totalWagering || '0');
    const recordedWagering = Number(bonus.wageringCompleted) || 0;
    const discrepancy = Math.abs(recordedWagering - calculatedWagering);

    // Skip if no wagering at all
    if (recordedWagering === 0 && calculatedWagering === 0) {
      return null;
    }

    // Calculate discrepancy percentage relative to the larger value
    const base = Math.max(recordedWagering, calculatedWagering, 1);
    const discrepancyPercent = (discrepancy / base) * 100;

    if (discrepancyPercent <= this.discrepancyThreshold) {
      return null;
    }

    this.logger.warn(
      `Discrepancy found for bonus ${bonus.id} (player ${bonus.playerId}): ` +
      `recorded=${recordedWagering}, calculated=${calculatedWagering}, ` +
      `diff=${discrepancy} (${discrepancyPercent.toFixed(2)}%)`,
    );

    let corrected = false;

    if (this.autoCorrect) {
      await this.correctWagering(bonus, recordedWagering, calculatedWagering);
      corrected = true;
    }

    // Log individual discrepancy to audit
    await this.auditService.log({
      tenantId: bonus.tenantId,
      action: BonusAuditAction.WAGERING_FAILED,
      level: discrepancyPercent > 20 ? AuditLevel.CRITICAL : AuditLevel.WARNING,
      playerId: bonus.playerId,
      bonusId: bonus.bonusId,
      description: `Wagering discrepancy: recorded=${recordedWagering}, actual=${calculatedWagering} (${discrepancyPercent.toFixed(2)}%)`,
      metadata: {
        playerBonusId: bonus.id,
        recordedWagering,
        calculatedWagering,
        discrepancy,
        discrepancyPercent,
        corrected,
      },
    });

    return {
      playerBonusId: bonus.id,
      playerId: bonus.playerId,
      tenantId: bonus.tenantId,
      bonusId: bonus.bonusId,
      recordedWagering,
      calculatedWagering,
      discrepancy,
      discrepancyPercent,
      corrected,
    };
  }

  private async correctWagering(
    bonus: PlayerBonus,
    oldValue: number,
    correctValue: number,
  ): Promise<void> {
    // Log previous state before correction
    await this.auditService.log({
      tenantId: bonus.tenantId,
      action: BonusAuditAction.WAGERING_ADJUSTED,
      level: AuditLevel.WARNING,
      playerId: bonus.playerId,
      bonusId: bonus.bonusId,
      previousState: { wageringCompleted: oldValue },
      newState: { wageringCompleted: correctValue },
      description: `Auto-corrected wagering from ${oldValue} to ${correctValue}`,
    });

    await this.playerBonusRepo.update(bonus.id, {
      wageringCompleted: correctValue,
    });

    // Check if correction means wagering is now complete
    const wageringRequired = Number(bonus.wageringRequired) || 0;
    if (wageringRequired > 0 && correctValue >= wageringRequired) {
      this.logger.log(
        `Wagering now complete after correction for bonus ${bonus.id}`,
      );

      // Load parent Bonus entity to check sticky flag
      const parentBonus = await this.bonusRepo.findOne({ where: { id: bonus.bonusId } });
      let withdrawableAmount: number;

      if (parentBonus?.isSticky) {
        // Sticky bonus: only winnings above the original bonus amount are withdrawable
        const originalBonusAmount = Number(bonus.bonusAmount) || 0;
        const currentBalance = Number(bonus.bonusBalance) || 0;
        withdrawableAmount = Math.max(0, currentBalance - originalBonusAmount);
      } else {
        withdrawableAmount = bonus.bonusBalance;
      }

      await this.playerBonusRepo.update(bonus.id, {
        status: PlayerBonusStatus.COMPLETED,
        completedAt: new Date(),
        withdrawableAmount,
      });
    }

    this.logger.log(
      `Corrected wagering for bonus ${bonus.id}: ${oldValue} -> ${correctValue}`,
    );
  }
}
