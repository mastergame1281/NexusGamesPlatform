import {
  Injectable,
  BadRequestException,
  Logger,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { TransactionService } from '@modules/transactions/services/transaction.service';
import { PaymentMethodService } from '@modules/providers/services/payment-method.service';
import { ProviderService } from '@modules/providers/services/provider.service';
import { WalletsService } from '@modules/wallets/services/wallets.service';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { AuthServiceClient } from '@clients/auth-service.client';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import { BonusEngineClient } from '@clients/bonus-engine.client';
import {
  TransactionType,
  TransactionStatus,
  Transaction,
} from '@modules/transactions/entities/transaction.entity';
import {
  InitiateDepositDto,
  InitiateWithdrawalDto,
  PaymentStatusResponse,
  PaymentSummaryResponse,
} from '../dto/payment.dto';
import { H2HSubmitResponseDto } from '../dto/h2h-submit.dto';
import Decimal from 'decimal.js';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly transactionService: TransactionService,
    private readonly paymentMethodService: PaymentMethodService,
    private readonly providerService: ProviderService,
    private readonly walletsService: WalletsService,
    private readonly kafkaProducer: KafkaProducerService,
    private readonly authServiceClient: AuthServiceClient,
    private readonly gammatrixCoreClient: GammatrixCoreClient,
    private readonly bonusEngineClient: BonusEngineClient,
  ) {}

  /**
   * Initiate a deposit transaction
   */
  async initiateDeposit(
    userId: string,
    tenantId: string,
    dto: InitiateDepositDto,
    userIp?: string,
    userAgent?: string,
  ): Promise<PaymentStatusResponse> {
    this.logger.log(`Initiating deposit for user ${userId}: ${dto.amount} ${dto.currency}`);

    // 0. Verify player eligibility for deposits (no email verification required)
    const eligibility = await this.authServiceClient.verifyDepositEligibility(userId);
    if (!eligibility.eligible) {
      throw new ForbiddenException(
        `Player not eligible for deposits: ${eligibility.reason}`,
      );
    }

    // 1. Get and validate payment method
    const paymentMethod = await this.paymentMethodService.findById(dto.paymentMethodId);

    if (!paymentMethod.supportsDeposit) {
      throw new BadRequestException('This payment method does not support deposits');
    }

    // 2. Validate currency support
    if (!paymentMethod.supportedCurrencies.includes(dto.currency)) {
      throw new BadRequestException(
        `Currency ${dto.currency} not supported by this payment method`,
      );
    }

    // 3. Validate amount against limits
    const validation = this.paymentMethodService.validateAmount(
      paymentMethod,
      dto.amount,
      'deposit',
    );

    if (!validation.valid) {
      throw new BadRequestException(validation.error);
    }

    // 4. Calculate fees
    const feeResult = this.paymentMethodService.calculateFee(
      paymentMethod,
      dto.amount,
      'deposit',
    );

    // 5. Resolve wallet (find or use provided)
    let walletId = dto.walletId;
    if (!walletId) {
      const wallet = await this.walletsService.getPlayerWalletByCurrency(userId, dto.currency);
      if (!wallet) {
        throw new BadRequestException(`No ${dto.currency} wallet found for user`);
      }
      walletId = wallet.walletId;
    }

    // 6. Create transaction
    const transaction = await this.transactionService.createTransaction({
      userId,
      type: TransactionType.DEPOSIT,
      amount: dto.amount,
      currency: dto.currency,
      paymentMethod: paymentMethod.code,
      paymentDetails: dto.paymentDetails,
      userIp,
      userAgent,
      metadata: {
        tenantId,
        walletId,
        paymentMethodId: dto.paymentMethodId,
        returnUrl: dto.returnUrl,
        ...dto.metadata,
      },
    });

    // 7. Process the transaction (pass transaction to avoid read-replica lag)
    try {
      const processed = await this.transactionService.processTransaction(
        transaction.id,
        tenantId,
        transaction,
      );

      return this.toStatusResponse(processed);
    } catch (error) {
      this.logger.error(`Deposit processing failed: ${error.message}`);
      // Return the transaction we already have (avoid replica read)
      return this.toStatusResponse(transaction);
    }
  }

  /**
   * Initiate a withdrawal transaction
   */
  async initiateWithdrawal(
    userId: string,
    tenantId: string,
    dto: InitiateWithdrawalDto,
    userIp?: string,
    userAgent?: string,
  ): Promise<PaymentStatusResponse> {
    this.logger.log(`Initiating withdrawal for user ${userId}: ${dto.amount} ${dto.currency}`);

    // 0. Verify player eligibility for withdrawals (requires email verification)
    const eligibility = await this.authServiceClient.verifyWithdrawalEligibility(userId);
    if (!eligibility.eligible) {
      throw new ForbiddenException(
        `Player not eligible for withdrawals: ${eligibility.reason}`,
      );
    }

    // 1. Get and validate payment method
    const paymentMethod = await this.paymentMethodService.findById(dto.paymentMethodId);

    if (!paymentMethod.supportsWithdrawal) {
      throw new BadRequestException('This payment method does not support withdrawals');
    }

    // 2. Validate currency support
    if (!paymentMethod.supportedCurrencies.includes(dto.currency)) {
      throw new BadRequestException(
        `Currency ${dto.currency} not supported by this payment method`,
      );
    }

    // 3. Validate amount against limits
    const validation = this.paymentMethodService.validateAmount(
      paymentMethod,
      dto.amount,
      'withdrawal',
    );

    if (!validation.valid) {
      throw new BadRequestException(validation.error);
    }

    // 4. Check KYC requirements
    if (paymentMethod.requiresKyc && paymentMethod.kycLevelRequired) {
      const kycVerification = await this.gammatrixCoreClient.verifyKycLevel(
        userId,
        paymentMethod.kycLevelRequired,
      );

      if (!kycVerification.verified) {
        this.logger.warn(
          `KYC verification failed for user ${userId}: ${kycVerification.reason}`,
        );
        throw new ForbiddenException(
          `KYC verification required. ${kycVerification.reason}. Please complete KYC verification to use this payment method.`,
        );
      }

      this.logger.log(
        `KYC verified for user ${userId}: level ${kycVerification.currentLevel} meets requirement ${kycVerification.requiredLevel}`,
      );
    }

    // 5. Calculate fees
    const feeResult = this.paymentMethodService.calculateFee(
      paymentMethod,
      dto.amount,
      'withdrawal',
    );

    // 6. Resolve wallet and check balance
    let walletId = dto.walletId;
    if (!walletId) {
      const wallet = await this.walletsService.getPlayerWalletByCurrency(userId, dto.currency);
      if (!wallet) {
        throw new BadRequestException(`No ${dto.currency} wallet found for user`);
      }
      walletId = wallet.walletId;
    }

    // Check balance
    const hasBalance = await this.walletsService.checkBalance(
      walletId!,
      dto.amount,
      dto.currency,
    );

    if (!hasBalance.sufficient) {
      throw new BadRequestException(
        `Insufficient balance. Available: ${hasBalance.available} ${dto.currency}`,
      );
    }

    // 7. Check wagering requirements BEFORE reserving funds
    // This prevents stuck funds if wagering check fails or bonus-engine is unavailable
    try {
      const wageringCheck = await this.bonusEngineClient.checkWageringRequirements(userId, tenantId);

      if (wageringCheck.hasIncompleteWagering) {
        this.logger.warn(
          `Withdrawal rejected for user ${userId}: incomplete wagering. ` +
          `Remaining: ${wageringCheck.totalRemaining}`,
        );

        // Build rejection message with bonus details
        const bonusDetails = wageringCheck.activeBonuses
          .map(b => `${b.bonusName}: ${b.remaining.toFixed(2)} remaining (${b.percentage.toFixed(1)}% complete)`)
          .join('; ');

        throw new BadRequestException({
          message: `Complete wagering requirements before withdrawing. ${bonusDetails}`,
          code: 'WAGERING_INCOMPLETE',
          details: {
            totalRemaining: wageringCheck.totalRemaining,
            activeBonuses: wageringCheck.activeBonuses,
          },
        });
      }
    } catch (error) {
      // If it's our own BadRequestException, rethrow it
      if (error instanceof BadRequestException) {
        throw error;
      }

      // FAIL-CLOSED: Block withdrawal on ANY API error
      this.logger.error(`Wagering check failed, blocking withdrawal: ${error.message}`);

      throw new ServiceUnavailableException(
        'Unable to verify wagering requirements. Please try again later.',
      );
    }

    // 8. Reserve funds in wallet (only after wagering check passes)
    await this.walletsService.reserveFunds(walletId!, dto.amount);

    // 9. Create transaction
    const transaction = await this.transactionService.createTransaction({
      userId,
      type: TransactionType.WITHDRAWAL,
      amount: dto.amount,
      currency: dto.currency,
      paymentMethod: paymentMethod.code,
      paymentDetails: dto.withdrawalDetails,
      userIp,
      userAgent,
      metadata: {
        tenantId,
        walletId,
        paymentMethodId: dto.paymentMethodId,
        fundsReserved: true,
        ...dto.metadata,
      },
    });

    // 10. Process the transaction (pass transaction to avoid read-replica lag)
    try {
      const processed = await this.transactionService.processTransaction(
        transaction.id,
        tenantId,
        transaction,
      );

      return this.toStatusResponse(processed);
    } catch (error) {
      this.logger.error(`Withdrawal processing failed: ${error.message}`);

      // Safety net: ensure reserved funds are released if transaction processing threw
      if (transaction?.metadata?.fundsReserved && !transaction?.metadata?.fundsReleased && walletId) {
        try {
          this.logger.warn(`Safety net: releasing unreleased funds for ${transaction.id}`);
          await this.walletsService.releaseFunds(walletId, dto.amount);
          await this.transactionService.updateTransactionMetadata(transaction.id, {
            ...transaction.metadata,
            fundsReleased: true,
            releasedAt: new Date().toISOString(),
          });
        } catch (releaseError) {
          this.logger.error(`Safety net fund release failed for ${transaction.id}: ${releaseError.message}`);
        }
      }
      return this.toStatusResponse(transaction);
    }
  }

  /**
   * Get payment summary before initiating (preview fees, limits, etc.)
   */
  async getDepositSummary(
    userId: string,
    amount: number,
    currency: string,
    paymentMethodId: string,
  ): Promise<PaymentSummaryResponse> {
    const paymentMethod = await this.paymentMethodService.findById(paymentMethodId);

    const validation = this.paymentMethodService.validateAmount(
      paymentMethod,
      amount,
      'deposit',
    );

    const feeResult = this.paymentMethodService.calculateFee(
      paymentMethod,
      amount,
      'deposit',
    );

    return {
      amount,
      currency,
      fee: {
        percent: feeResult.feePercent.toString(),
        fixed: feeResult.feeFixed.toString(),
        total: feeResult.totalFee.toString(),
      },
      netAmount: feeResult.netAmount.toString(),
      paymentMethod: {
        id: paymentMethod.id,
        name: paymentMethod.displayName,
        type: paymentMethod.type,
      },
      limits: {
        min: paymentMethod.minDeposit,
        max: paymentMethod.maxDeposit,
      },
      processingTime: paymentMethod.depositProcessingTime,
      isValid: validation.valid,
      validationError: validation.error,
    };
  }

  /**
   * Get withdrawal summary before initiating
   */
  async getWithdrawalSummary(
    userId: string,
    amount: number,
    currency: string,
    paymentMethodId: string,
  ): Promise<PaymentSummaryResponse> {
    const paymentMethod = await this.paymentMethodService.findById(paymentMethodId);

    const validation = this.paymentMethodService.validateAmount(
      paymentMethod,
      amount,
      'withdrawal',
    );

    const feeResult = this.paymentMethodService.calculateFee(
      paymentMethod,
      amount,
      'withdrawal',
    );

    // Check balance
    let balanceValid = true;
    let balanceError: string | undefined;

    try {
      const wallet = await this.walletsService.getPlayerWalletByCurrency(userId, currency);
      if (!wallet) {
        balanceValid = false;
        balanceError = `No ${currency} wallet found`;
      } else {
        const hasBalance = await this.walletsService.checkBalance(wallet.walletId, amount, currency);

        if (!hasBalance.sufficient) {
          balanceValid = false;
          balanceError = `Insufficient balance. Available: ${hasBalance.available}`;
        }
      }
    } catch (error) {
      balanceValid = false;
      balanceError = 'Unable to verify balance';
    }

    return {
      amount,
      currency,
      fee: {
        percent: feeResult.feePercent.toString(),
        fixed: feeResult.feeFixed.toString(),
        total: feeResult.totalFee.toString(),
      },
      netAmount: feeResult.netAmount.toString(),
      paymentMethod: {
        id: paymentMethod.id,
        name: paymentMethod.displayName,
        type: paymentMethod.type,
      },
      limits: {
        min: paymentMethod.minWithdrawal,
        max: paymentMethod.maxWithdrawal,
      },
      processingTime: paymentMethod.withdrawalProcessingTime,
      isValid: validation.valid && balanceValid,
      validationError: validation.error || balanceError,
    };
  }

  /**
   * Get transaction status
   */
  async getPaymentStatus(
    transactionId: string,
    userId: string,
  ): Promise<PaymentStatusResponse> {
    const transaction = await this.transactionService.findById(transactionId);

    // Verify ownership
    if (transaction.userId !== userId) {
      throw new ForbiddenException('You do not have access to this transaction');
    }

    return this.toStatusResponse(transaction);
  }

  /**
   * Submit H2H transaction for verification
   * Used when customer has sent money to agent_number and provides their transaction ID
   */
  async submitH2HTransaction(
    transactionId: string,
    customerTransactionId: string,
    customerNumber: string | undefined,
    user: { sub: string },
  ): Promise<H2HSubmitResponseDto> {
    // 1. Find the transaction
    const transaction = await this.transactionService.findById(transactionId);

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    // Verify ownership
    if (transaction.userId !== user.sub) {
      throw new ForbiddenException('You do not have access to this transaction');
    }

    // 2. Validate transaction state
    if (transaction.status !== TransactionStatus.PENDING && transaction.status !== TransactionStatus.AUTHORIZED) {
      throw new BadRequestException(
        `Transaction is ${transaction.status}, cannot submit H2H`,
      );
    }

    // 3. Check if H2H was already submitted successfully (prevent re-submission)
    if (transaction.metadata?.h2hCustomerTxnId && !transaction.metadata?.h2hSubmitError) {
      throw new BadRequestException(
        `H2H already submitted with TRX ID: ${transaction.metadata.h2hCustomerTxnId}. Create a new deposit to try again.`,
      );
    }

    // 4. Validate service type supports H2H (only p2p_agent)
    const serviceType = transaction.paymentDetails?.serviceType;
    if (serviceType !== 'p2p_agent') {
      throw new BadRequestException(
        'H2H mode only supported for p2p_agent service type',
      );
    }

    // 4. Get provider and submit H2H
    const merchantPaymentId = `TXN_${transaction.id}`;
    const tenantId = transaction.tenantId || transaction.metadata?.tenantId || 'default';

    const result = await this.providerService.submitH2HTransaction(
      tenantId,
      'pay2local',
      merchantPaymentId,
      customerTransactionId,
      customerNumber,
    );

    if (!result.success) {
      // Update transaction metadata with error
      await this.transactionService.updateTransactionMetadata(transaction.id, {
        ...transaction.metadata,
        h2hSubmitError: result.errorMessage,
        h2hSubmitAttempt: new Date().toISOString(),
      });
      throw new BadRequestException(result.errorMessage);
    }

    // 5. Update transaction with H2H submit data
    const newStatus = result.status === 'Approved'
      ? TransactionStatus.PROCESSING
      : TransactionStatus.PENDING;

    await this.transactionService.updateTransactionMetadata(transaction.id, {
      ...transaction.metadata,
      h2hCustomerTxnId: customerTransactionId,
      h2hSubmitStatus: result.status,
      h2hSubmitTime: new Date().toISOString(),
    });

    if (newStatus !== transaction.status) {
      await this.transactionService.updateStatus(transaction.id, newStatus);
    }

    return {
      success: true,
      status: result.status || 'Pending',
      message: result.data?.message || 'Transaction submitted for verification',
      data: result.data ? {
        requestedAmount: result.data.requested_amount,
        merchantPaymentId: result.data.merchant_payment_id,
        serviceType: result.data.service_type,
        agentNumber: result.data.agent_number,
        transactionId: result.data.transaction_id,
      } : undefined,
    };
  }

  /**
   * Convert transaction to status response
   */
  private toStatusResponse(transaction: Transaction): PaymentStatusResponse {
    const response: PaymentStatusResponse = {
      transactionId: transaction.id,
      status: transaction.status,
      amount: transaction.amount,
      currency: transaction.currency,
      fee: transaction.fee,
      netAmount: transaction.netAmount,
      paymentMethod: transaction.paymentMethod,
      createdAt: transaction.createdAt,
      processedAt: transaction.processedAt,
      completedAt: transaction.completedAt,
    };

    // Add action details if transaction requires user action
    if (transaction.status === TransactionStatus.AUTHORIZED) {
      response.requiresAction = true;
      response.actionType = transaction.metadata?.actionType || 'redirect';
      response.redirectUrl = transaction.metadata?.redirectUrl;
      response.actionData = transaction.metadata?.actionData;
    }

    // Add agentNumber for H2H deposits (p2p_agent service type)
    if (transaction.metadata?.actionData?.agentNumber) {
      response.agentNumber = transaction.metadata.actionData.agentNumber;
    }

    return response;
  }
}
