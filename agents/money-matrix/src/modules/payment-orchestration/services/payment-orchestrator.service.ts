import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Transaction, TransactionStatus, TransactionType } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';
import { ProviderService } from '@modules/providers/services/provider.service';
import { RoutingEngineService } from './routing-engine.service';
import { FailoverService } from './failover.service';
import { OrchestrationState } from '../entities/orchestration-state.entity';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { HealthMetricsService } from '@modules/provider-health/services/health-metrics.service';
import {
  DepositRequest,
  DepositResult,
  WithdrawalRequest,
  WithdrawalResult,
  PaymentMethod,
  ProviderSelection,
  ProviderHealth,
} from '../types';
import { IPaymentOrchestrator, CallbackResult, CancellationResult } from '../interfaces/payment-orchestrator.interface';

@Injectable()
export class PaymentOrchestratorService implements IPaymentOrchestrator {
  private readonly logger = new Logger(PaymentOrchestratorService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    @InjectRepository(OrchestrationState)
    private readonly stateRepo: Repository<OrchestrationState>,
    private readonly providerService: ProviderService,
    private readonly routingEngine: RoutingEngineService,
    private readonly failover: FailoverService,
    private readonly healthMetrics: HealthMetricsService,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Initiate deposit with smart provider routing and failover
   */
  async initiateDeposit(request: DepositRequest): Promise<DepositResult> {
    this.logger.log(
      `Initiating deposit for player ${request.playerId}: ${request.amount} ${request.currency}`,
    );

    // Create transaction record
    const transaction = await this.createTransaction(request, TransactionType.DEPOSIT);

    try {
      // Select optimal provider
      const selection = await this.routingEngine.selectProvider({
        amount: request.amount,
        currency: request.currency,
        country: this.extractCountryFromIP(request.ipAddress), // Implement IP geolocation
        paymentMethod: request.method,
        tenantId: request.tenantId,
        playerId: request.playerId,
        transactionId: transaction.id,
        transactionType: 'deposit',
      });

      // Set fallback chain
      await this.failover.setFallbackChain(
        transaction.id,
        request.tenantId,
        selection.fallbackProviders,
      );

      // Get provider entity
      const provider = await this.providerRepo.findOne({
        where: { id: selection.providerId },
      });

      if (!provider) {
        throw new Error(`Provider ${selection.provider} not found`);
      }

      // Execute payment with failover
      const result = await this.failover.executeWithFailover(
        async () => this.executeProviderPayment(transaction, provider),
        {
          transactionId: transaction.id,
          tenantId: request.tenantId,
          playerId: request.playerId,
          currentProvider: selection.providerId,
          attemptNumber: 0,
          error: null,
        },
        selection.fallbackProviders,
      );

      // Update transaction with result
      transaction.status = result.success
        ? TransactionStatus.SUCCESS
        : TransactionStatus.FAILED;
      transaction.externalTransactionId = result.externalId;
      transaction.processedAt = new Date();
      if (result.success) {
        transaction.completedAt = new Date();
      } else {
        transaction.errorCode = result.errorCode;
        transaction.errorMessage = result.errorMessage;
      }
      await this.transactionRepo.save(transaction);

      // Emit event
      await this.kafkaProducer.emit(
        result.success ? 'wallet.deposit' : 'payments.deposit_failed',
        transaction.id,
        {
          transactionId: transaction.id,
          playerId: request.playerId,
          tenantId: request.tenantId,
          amount: request.amount,
          currency: request.currency,
          provider: selection.provider,
          externalId: result.externalId,
        },
      );

      return {
        transactionId: transaction.id,
        status: result.success ? 'completed' : 'failed',
        amount: request.amount,
        currency: request.currency,
        provider: selection.provider,
        redirectUrl: result.redirectUrl,
        qrCode: result.metadata?.qrCode,
        requiresSCA: result.metadata?.requiresSCA,
        routingDecision: {
          selectedProvider: selection.provider,
          providerId: selection.providerId,
          reason: [selection.reason],
          score: selection.score,
          alternativeProviders: selection.fallbackProviders,
          decisionTime: new Date(),
          routingRulesApplied: [],
        },
      };
    } catch (error) {
      this.logger.error(`Deposit failed: ${error.message}`, error.stack);

      transaction.status = TransactionStatus.FAILED;
      transaction.errorCode = 'ORCHESTRATION_FAILED';
      transaction.errorMessage = error.message;
      await this.transactionRepo.save(transaction);

      throw error;
    }
  }

  /**
   * Initiate withdrawal with validation and routing
   */
  async initiateWithdrawal(request: WithdrawalRequest): Promise<WithdrawalResult> {
    this.logger.log(
      `Initiating withdrawal for player ${request.playerId}: ${request.amount} ${request.currency}`,
    );

    // Create transaction record
    const transaction = await this.createTransaction(request, TransactionType.WITHDRAWAL);

    try {
      // Select optimal provider
      const selection = await this.routingEngine.selectProvider({
        amount: request.amount,
        currency: request.currency,
        country: this.extractCountryFromIP(request.ipAddress),
        paymentMethod: request.method,
        tenantId: request.tenantId,
        playerId: request.playerId,
        transactionId: transaction.id,
        transactionType: 'withdrawal',
      });

      // Get provider entity
      const provider = await this.providerRepo.findOne({
        where: { id: selection.providerId },
      });

      if (!provider) {
        throw new Error(`Provider ${selection.provider} not found`);
      }

      // Execute withdrawal with failover
      const result = await this.failover.executeWithFailover(
        async () => this.executeProviderPayment(transaction, provider),
        {
          transactionId: transaction.id,
          tenantId: request.tenantId,
          playerId: request.playerId,
          currentProvider: selection.providerId,
          attemptNumber: 0,
          error: null,
        },
        selection.fallbackProviders,
      );

      // Update transaction
      transaction.status = result.success
        ? TransactionStatus.SUCCESS
        : TransactionStatus.FAILED;
      transaction.externalTransactionId = result.externalId;
      transaction.processedAt = new Date();
      if (result.success) {
        transaction.completedAt = new Date();
      }
      await this.transactionRepo.save(transaction);

      return {
        withdrawalId: transaction.id,
        status: result.success ? 'completed' : 'failed',
        amount: request.amount,
        currency: request.currency,
        provider: selection.provider,
        requiresApproval: false, // TODO: Implement approval logic
        routingDecision: {
          selectedProvider: selection.provider,
          providerId: selection.providerId,
          reason: [selection.reason],
          score: selection.score,
          alternativeProviders: selection.fallbackProviders,
          decisionTime: new Date(),
          routingRulesApplied: [],
        },
      };
    } catch (error) {
      this.logger.error(`Withdrawal failed: ${error.message}`, error.stack);

      transaction.status = TransactionStatus.FAILED;
      transaction.errorCode = 'ORCHESTRATION_FAILED';
      transaction.errorMessage = error.message;
      await this.transactionRepo.save(transaction);

      throw error;
    }
  }

  /**
   * Get available deposit methods for player
   */
  async getAvailableDepositMethods(
    playerId: string,
    tenantId: string,
    amount?: number,
    currency?: string,
  ): Promise<PaymentMethod[]> {
    // TODO: Implement based on player location, KYC level, limits
    const providers = await this.providerRepo.find({
      where: { isActive: true },
    });

    return providers.map((p) => ({
      id: p.id,
      type: 'card' as any,
      name: p.code,
      displayName: p.name,
      logo: '',
      minAmount: parseFloat(p.minDepositAmount),
      maxAmount: parseFloat(p.maxDepositAmount),
      currencies: p.supportedCurrencies,
      countries: p.supportedCountries,
      processingTime: 'instant',
      fees: {
        fixed: parseFloat(p.depositFeeFixed),
        percentage: parseFloat(p.depositFeePercent),
      },
    }));
  }

  /**
   * Get available withdrawal methods
   */
  async getAvailableWithdrawalMethods(
    playerId: string,
    tenantId: string,
    amount: number,
    currency: string,
  ): Promise<PaymentMethod[]> {
    // TODO: Prefer same method as deposit (AML requirement)
    return this.getAvailableDepositMethods(playerId, tenantId, amount, currency);
  }

  /**
   * Handle payment callback/webhook
   */
  async handlePaymentCallback(
    provider: string,
    payload: unknown,
  ): Promise<CallbackResult> {
    this.logger.log(`Received callback from provider: ${provider}`);

    // TODO: Implement webhook validation and processing
    return {
      success: true,
      message: 'Callback processed',
    };
  }

  /**
   * Cancel pending withdrawal
   */
  async cancelWithdrawal(
    withdrawalId: string,
    playerId: string,
    tenantId: string,
  ): Promise<CancellationResult> {
    const transaction = await this.transactionRepo.findOne({
      where: { id: withdrawalId, userId: playerId, tenantId },
    });

    if (!transaction) {
      return {
        success: false,
        withdrawalId,
        message: 'Withdrawal not found',
      };
    }

    if (transaction.status !== TransactionStatus.PENDING) {
      return {
        success: false,
        withdrawalId,
        message: 'Withdrawal cannot be cancelled in current status',
      };
    }

    transaction.status = TransactionStatus.CANCELLED;
    await this.transactionRepo.save(transaction);

    return {
      success: true,
      withdrawalId,
      message: 'Withdrawal cancelled successfully',
    };
  }

  /**
   * Get optimal provider for transaction
   */
  async selectProvider(
    method: string,
    amount: number,
    currency: string,
    country: string,
    tenantId: string,
  ): Promise<ProviderSelection> {
    return this.routingEngine.selectProvider({
      amount,
      currency,
      country,
      paymentMethod: method,
      tenantId,
      playerId: 'preview',
      transactionId: uuidv4(),
      transactionType: 'deposit',
    });
  }

  /**
   * Check provider health
   */
  async getProviderHealth(providerId: string): Promise<ProviderHealth> {
    const health = await this.healthMetrics.getProviderHealth(providerId);

    if (!health) {
      return {
        provider: providerId,
        status: 'down',
        successRate24h: 0,
        avgResponseTime: 0,
      };
    }

    return {
      provider: health.providerCode,
      status: health.isHealthy ? 'healthy' : 'degraded',
      successRate24h: health.currentMetrics.successRate,
      avgResponseTime: health.currentMetrics.avgResponseTime,
    };
  }

  /**
   * Execute payment with provider
   */
  private async executeProviderPayment(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<any> {
    const startTime = Date.now();

    try {
      const result = await this.providerService.processPayment(transaction, provider);

      const responseTime = Date.now() - startTime;

      // Record metrics
      this.healthMetrics.recordTransaction(
        provider.id,
        result.success,
        responseTime,
        transaction.amount,
        transaction.currency.toString(),
        result.errorCode,
      );

      return result;
    } catch (error) {
      const responseTime = Date.now() - startTime;

      // Record metrics
      this.healthMetrics.recordTransaction(
        provider.id,
        false,
        responseTime,
        transaction.amount,
        transaction.currency.toString(),
        error.code,
      );

      throw error;
    }
  }

  /**
   * Create transaction record
   */
  private async createTransaction(
    request: DepositRequest | WithdrawalRequest,
    type: TransactionType,
  ): Promise<Transaction> {
    const transaction = this.transactionRepo.create({
      userId: request.playerId,
      tenantId: request.tenantId,
      type,
      status: TransactionStatus.PENDING,
      amount: request.amount.toString(),
      currency: request.currency as any,
      netAmount: request.amount.toString(),
      fee: '0',
      paymentMethod: request.method,
      userIp: request.ipAddress,
      idempotencyKey: uuidv4(),
    });

    return this.transactionRepo.save(transaction);
  }

  /**
   * Extract country from IP address (stub - implement with IP geolocation service)
   *
   * TODO: This needs real implementation with IP geolocation service.
   * Options for production implementation:
   * - MaxMind GeoIP2: https://www.maxmind.com/en/geoip2-services-and-databases
   * - IPInfo: https://ipinfo.io/
   * - IP2Location: https://www.ip2location.com/
   *
   * For now, basic IP range detection for common country blocks:
   */
  private extractCountryFromIP(ipAddress: string): string {
    // TODO: Integrate with IP geolocation service (MaxMind, IPInfo, etc.)
    // This is a placeholder implementation - NOT PRODUCTION READY

    // Basic IPv4 validation
    if (!ipAddress || !this.isValidIPv4(ipAddress)) {
      return 'US'; // Default for invalid IPs
    }

    // Simple country detection based on IP ranges (INCOMPLETE - for development only)
    // Real implementation should use a proper geolocation database
    const firstOctet = parseInt(ipAddress.split('.')[0]);

    // These are simplified ranges - NOT accurate for production use
    if (firstOctet >= 80 && firstOctet <= 95) {
      return 'GB'; // UK IP ranges (simplified)
    } else if (firstOctet >= 46 && firstOctet <= 46) {
      return 'DE'; // German IP ranges (simplified)
    }

    return 'US'; // Default fallback
  }

  /**
   * Validate IPv4 address format
   */
  private isValidIPv4(ip: string): boolean {
    const ipv4Regex = /^(\d{1,3}\.){3}\d{1,3}$/;
    if (!ipv4Regex.test(ip)) return false;

    const octets = ip.split('.');
    return octets.every(octet => {
      const num = parseInt(octet);
      return num >= 0 && num <= 255;
    });
  }
}
