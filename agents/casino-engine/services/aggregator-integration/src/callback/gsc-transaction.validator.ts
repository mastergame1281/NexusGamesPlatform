import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { GscErrorCode, VALID_GSC_ACTIONS } from '../aggregator/gsc/gsc.types';

export interface ValidationResult {
  valid: boolean;
  errorCode?: number;
  errorMessage?: string;
  existingTransaction?: GscTransaction;
}

/**
 * Validates GSC transactions for duplicates, action validity, and wager existence
 */
@Injectable()
export class GscTransactionValidator {
  private readonly logger = new Logger(GscTransactionValidator.name);

  constructor(
    @InjectRepository(GscTransaction)
    private readonly gscTransactionRepository: Repository<GscTransaction>,
  ) {}

  /**
   * Validate that all actions in transaction list are valid GSC actions
   */
  validateActions(transactions: { action: string }[]): ValidationResult {
    const invalidAction = transactions.find(
      (tx) => !VALID_GSC_ACTIONS.includes(tx.action),
    );

    if (invalidAction) {
      this.logger.warn(`Invalid GSC action: ${invalidAction.action}`);
      return {
        valid: false,
        errorCode: GscErrorCode.INVALID_ACTION,
        errorMessage: `Invalid action: ${invalidAction.action}`,
      };
    }

    return { valid: true };
  }

  /**
   * Check if any transaction ID already exists (duplicate)
   */
  async findDuplicateById(
    transactions: { id: string }[],
  ): Promise<ValidationResult> {
    for (const tx of transactions) {
      const existing = await this.gscTransactionRepository.findOne({
        where: { gscTransactionId: tx.id },
      });

      if (existing) {
        this.logger.warn(`Duplicate transaction found: ${tx.id}`);
        return {
          valid: false,
          errorCode: GscErrorCode.DUPLICATE_TRANSACTION,
          errorMessage: `Duplicate transaction: ${tx.id}`,
          existingTransaction: existing,
        };
      }
    }

    return { valid: true };
  }

  /**
   * Check if a specific transaction ID exists
   */
  async transactionExists(transactionId: string): Promise<boolean> {
    const existing = await this.gscTransactionRepository.findOne({
      where: { gscTransactionId: transactionId },
    });
    return !!existing;
  }

  /**
   * Validate that original wager exists for cancel/rollback/void/refund actions
   */
  async validateWagerExists(wagerCode: string): Promise<ValidationResult> {
    const wager = await this.gscTransactionRepository.findOne({
      where: { wagerCode },
    });

    if (!wager) {
      this.logger.warn(`Wager not found: ${wagerCode}`);
      return {
        valid: false,
        errorCode: GscErrorCode.WAGER_NOT_FOUND,
        errorMessage: `Wager not found: ${wagerCode}`,
      };
    }

    return { valid: true, existingTransaction: wager };
  }

  /**
   * Check if an action has already been processed for a wager (duplicate action)
   */
  async validateNoDuplicateAction(
    wagerCode: string,
    action: string,
  ): Promise<ValidationResult> {
    const existing = await this.gscTransactionRepository.findOne({
      where: {
        wagerCode,
        action: action.toUpperCase(),
      },
    });

    if (existing) {
      this.logger.warn(`Duplicate ${action} for wager: ${wagerCode}`);
      return {
        valid: false,
        errorCode: GscErrorCode.DUPLICATE_TRANSACTION,
        errorMessage: `Duplicate ${action}: ${wagerCode}`,
        existingTransaction: existing,
      };
    }

    return { valid: true };
  }

  /**
   * Validate deposit transaction (cancel/rollback/void/refund/settled)
   * Returns error if wager doesn't exist or action is duplicate
   */
  async validateDepositAction(
    wagerCode: string,
    action: string,
  ): Promise<ValidationResult> {
    const actionUpper = action.toUpperCase();
    const requiresOriginal = ['CANCEL', 'ROLLBACK', 'VOID', 'REFUND', 'SETTLED', 'WIN'];
    const checkDuplicate = ['CANCEL', 'ROLLBACK', 'VOID', 'REFUND', 'SETTLED', 'WIN'];

    // Check if original wager exists for cancel/rollback/void/refund
    if (requiresOriginal.includes(actionUpper)) {
      const wagerResult = await this.validateWagerExists(wagerCode);
      if (!wagerResult.valid) {
        return wagerResult;
      }
    }

    // Check for duplicate action
    if (checkDuplicate.includes(actionUpper)) {
      const duplicateResult = await this.validateNoDuplicateAction(
        wagerCode,
        actionUpper,
      );
      if (!duplicateResult.valid) {
        return duplicateResult;
      }
    }

    return { valid: true };
  }

  /**
   * Find wager by wager code
   */
  async findByWagerCode(wagerCode: string): Promise<GscTransaction | null> {
    return this.gscTransactionRepository.findOne({
      where: { wagerCode },
    });
  }

  /**
   * Map GSC action to internal transaction type
   */
  mapActionToTransactionType(action: string): string {
    const mapping: Record<string, string> = {
      bet: 'BET',
      settled: 'WIN',
      rollback: 'REFUND',
      cancel: 'REFUND',
      void: 'REFUND',
      refund: 'REFUND',
      tip: 'TIP',
      bonus: 'BONUS',
      jackpot: 'JACKPOT',
      wbet: 'MANUAL_PAYOUT',
    };

    return mapping[action.toLowerCase()] || 'OTHER';
  }
}
