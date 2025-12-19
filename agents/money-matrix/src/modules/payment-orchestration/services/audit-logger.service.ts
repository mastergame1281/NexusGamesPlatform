import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';

export enum PaymentAuditEvent {
  // Routing Events
  ROUTING_DECISION_MADE = 'ROUTING_DECISION_MADE',
  PROVIDER_SELECTED = 'PROVIDER_SELECTED',
  PROVIDER_EXCLUDED = 'PROVIDER_EXCLUDED',
  FALLBACK_TRIGGERED = 'FALLBACK_TRIGGERED',

  // Transaction Events
  DEPOSIT_INITIATED = 'DEPOSIT_INITIATED',
  DEPOSIT_COMPLETED = 'DEPOSIT_COMPLETED',
  DEPOSIT_FAILED = 'DEPOSIT_FAILED',
  DEPOSIT_REFUNDED = 'DEPOSIT_REFUNDED',
  WITHDRAWAL_INITIATED = 'WITHDRAWAL_INITIATED',
  WITHDRAWAL_APPROVED = 'WITHDRAWAL_APPROVED',
  WITHDRAWAL_COMPLETED = 'WITHDRAWAL_COMPLETED',
  WITHDRAWAL_FAILED = 'WITHDRAWAL_FAILED',
  WITHDRAWAL_CANCELLED = 'WITHDRAWAL_CANCELLED',

  // Provider Events
  PROVIDER_FAILOVER = 'PROVIDER_FAILOVER',
  CIRCUIT_BREAKER_TRIGGERED = 'CIRCUIT_BREAKER_TRIGGERED',
  RETRY_ATTEMPTED = 'RETRY_ATTEMPTED',

  // Security Events
  PAYMENT_METHOD_ADDED = 'PAYMENT_METHOD_ADDED',
  PAYMENT_METHOD_REMOVED = 'PAYMENT_METHOD_REMOVED',
  CHARGEBACK_RECEIVED = 'CHARGEBACK_RECEIVED',
  FRAUD_DETECTED = 'FRAUD_DETECTED',

  // System Events
  MANUAL_INTERVENTION_REQUIRED = 'MANUAL_INTERVENTION_REQUIRED',
  ORCHESTRATION_TIMEOUT = 'ORCHESTRATION_TIMEOUT',
}

export interface AuditLogEntry {
  tenantId: string;
  event: PaymentAuditEvent;
  category: 'routing' | 'transaction' | 'provider' | 'security' | 'system';
  severity: 'info' | 'warning' | 'error' | 'critical';
  timestamp: Date;

  // Entity Identifiers
  transactionId?: string;
  playerId?: string;
  providerId?: string;

  // Event Details
  description: string;
  metadata: Record<string, any>;

  // Compliance Fields (GLI-19 §2.10)
  ipAddress?: string;
  userAgent?: string;
  amount?: number;
  currency?: string;

  // Traceability
  correlationId?: string;
  sessionId?: string;
}

@Injectable()
export class AuditLoggerService {
  private readonly logger = new Logger(AuditLoggerService.name);

  constructor(
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Log routing decision (GLI-19 compliance)
   */
  async logRoutingDecision(data: {
    transactionId: string;
    tenantId: string;
    playerId: string;
    selectedProvider: string;
    providerId: string;
    score: number;
    alternativeProviders: string[];
    routingRules: string[];
    amount: number;
    currency: string;
    paymentMethod: string;
    ipAddress: string;
  }): Promise<void> {
    const entry: AuditLogEntry = {
      tenantId: data.tenantId,
      event: PaymentAuditEvent.ROUTING_DECISION_MADE,
      category: 'routing',
      severity: 'info',
      timestamp: new Date(),
      transactionId: data.transactionId,
      playerId: data.playerId,
      providerId: data.providerId,
      description: `Provider ${data.selectedProvider} selected for transaction ${data.transactionId}`,
      metadata: {
        selectedProvider: data.selectedProvider,
        score: data.score,
        alternativeProviders: data.alternativeProviders,
        routingRules: data.routingRules,
        paymentMethod: data.paymentMethod,
      },
      amount: data.amount,
      currency: data.currency,
      ipAddress: data.ipAddress,
    };

    await this.writeAuditLog(entry);
  }

  /**
   * Log provider failover
   */
  async logProviderFailover(data: {
    transactionId: string;
    tenantId: string;
    playerId: string;
    fromProvider: string;
    toProvider: string;
    reason: string;
    attemptNumber: number;
  }): Promise<void> {
    const entry: AuditLogEntry = {
      tenantId: data.tenantId,
      event: PaymentAuditEvent.PROVIDER_FAILOVER,
      category: 'provider',
      severity: 'warning',
      timestamp: new Date(),
      transactionId: data.transactionId,
      playerId: data.playerId,
      description: `Provider failover: ${data.fromProvider} → ${data.toProvider}`,
      metadata: {
        fromProvider: data.fromProvider,
        toProvider: data.toProvider,
        reason: data.reason,
        attemptNumber: data.attemptNumber,
      },
    };

    await this.writeAuditLog(entry);
  }

  /**
   * Log circuit breaker trigger
   */
  async logCircuitBreakerTrigger(data: {
    tenantId: string;
    providerId: string;
    providerCode: string;
    state: string;
    failureCount: number;
    reason: string;
  }): Promise<void> {
    const entry: AuditLogEntry = {
      tenantId: data.tenantId,
      event: PaymentAuditEvent.CIRCUIT_BREAKER_TRIGGERED,
      category: 'provider',
      severity: 'error',
      timestamp: new Date(),
      providerId: data.providerId,
      description: `Circuit breaker ${data.state} for provider ${data.providerCode}`,
      metadata: {
        providerCode: data.providerCode,
        state: data.state,
        failureCount: data.failureCount,
        reason: data.reason,
      },
    };

    await this.writeAuditLog(entry);
  }

  /**
   * Log deposit transaction
   */
  async logDeposit(data: {
    transactionId: string;
    tenantId: string;
    playerId: string;
    providerId: string;
    status: 'initiated' | 'completed' | 'failed';
    amount: number;
    currency: string;
    ipAddress: string;
    userAgent: string;
    errorCode?: string;
    errorMessage?: string;
  }): Promise<void> {
    const eventMap = {
      initiated: PaymentAuditEvent.DEPOSIT_INITIATED,
      completed: PaymentAuditEvent.DEPOSIT_COMPLETED,
      failed: PaymentAuditEvent.DEPOSIT_FAILED,
    };

    const entry: AuditLogEntry = {
      tenantId: data.tenantId,
      event: eventMap[data.status],
      category: 'transaction',
      severity: data.status === 'failed' ? 'error' : 'info',
      timestamp: new Date(),
      transactionId: data.transactionId,
      playerId: data.playerId,
      providerId: data.providerId,
      description: `Deposit ${data.status}: ${data.amount} ${data.currency}`,
      metadata: {
        status: data.status,
        errorCode: data.errorCode,
        errorMessage: data.errorMessage,
      },
      amount: data.amount,
      currency: data.currency,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
    };

    await this.writeAuditLog(entry);
  }

  /**
   * Log withdrawal transaction
   */
  async logWithdrawal(data: {
    transactionId: string;
    tenantId: string;
    playerId: string;
    providerId: string;
    status: 'initiated' | 'approved' | 'completed' | 'failed' | 'cancelled';
    amount: number;
    currency: string;
    ipAddress: string;
    approvedBy?: string;
    errorCode?: string;
  }): Promise<void> {
    const eventMap = {
      initiated: PaymentAuditEvent.WITHDRAWAL_INITIATED,
      approved: PaymentAuditEvent.WITHDRAWAL_APPROVED,
      completed: PaymentAuditEvent.WITHDRAWAL_COMPLETED,
      failed: PaymentAuditEvent.WITHDRAWAL_FAILED,
      cancelled: PaymentAuditEvent.WITHDRAWAL_CANCELLED,
    };

    const entry: AuditLogEntry = {
      tenantId: data.tenantId,
      event: eventMap[data.status],
      category: 'transaction',
      severity: data.status === 'failed' ? 'error' : 'info',
      timestamp: new Date(),
      transactionId: data.transactionId,
      playerId: data.playerId,
      providerId: data.providerId,
      description: `Withdrawal ${data.status}: ${data.amount} ${data.currency}`,
      metadata: {
        status: data.status,
        approvedBy: data.approvedBy,
        errorCode: data.errorCode,
      },
      amount: data.amount,
      currency: data.currency,
      ipAddress: data.ipAddress,
    };

    await this.writeAuditLog(entry);
  }

  /**
   * Log retry attempt
   */
  async logRetryAttempt(data: {
    transactionId: string;
    tenantId: string;
    playerId: string;
    providerId: string;
    attemptNumber: number;
    maxAttempts: number;
    reason: string;
  }): Promise<void> {
    const entry: AuditLogEntry = {
      tenantId: data.tenantId,
      event: PaymentAuditEvent.RETRY_ATTEMPTED,
      category: 'provider',
      severity: 'warning',
      timestamp: new Date(),
      transactionId: data.transactionId,
      playerId: data.playerId,
      providerId: data.providerId,
      description: `Retry attempt ${data.attemptNumber}/${data.maxAttempts}`,
      metadata: {
        attemptNumber: data.attemptNumber,
        maxAttempts: data.maxAttempts,
        reason: data.reason,
      },
    };

    await this.writeAuditLog(entry);
  }

  /**
   * Log manual intervention required
   */
  async logManualIntervention(data: {
    transactionId: string;
    tenantId: string;
    playerId: string;
    providerId: string;
    reason: string;
    stateSnapshot: any;
  }): Promise<void> {
    const entry: AuditLogEntry = {
      tenantId: data.tenantId,
      event: PaymentAuditEvent.MANUAL_INTERVENTION_REQUIRED,
      category: 'system',
      severity: 'critical',
      timestamp: new Date(),
      transactionId: data.transactionId,
      playerId: data.playerId,
      providerId: data.providerId,
      description: `Manual intervention required: ${data.reason}`,
      metadata: {
        reason: data.reason,
        stateSnapshot: data.stateSnapshot,
      },
    };

    await this.writeAuditLog(entry);
  }

  /**
   * Write audit log entry
   */
  private async writeAuditLog(entry: AuditLogEntry): Promise<void> {
    try {
      // Send to Kafka for centralized logging
      await this.kafkaProducer.emit(
        'audit.payment',
        entry.transactionId || entry.tenantId,
        {
          ...entry,
          timestamp: entry.timestamp.toISOString(),
        },
      );

      // Also log to application logs for immediate visibility
      const logMethod = this.getLogMethod(entry.severity);
      this.logger[logMethod](
        `[${entry.event}] ${entry.description}`,
        entry.metadata,
      );
    } catch (error) {
      // Critical: audit logging should never fail silently
      this.logger.error(
        `Failed to write audit log: ${error.message}`,
        error.stack,
      );

      // Fallback: at minimum log to console
      console.error('[AUDIT_LOG_FAILURE]', entry);
    }
  }

  /**
   * Get logger method based on severity
   */
  private getLogMethod(severity: string): 'log' | 'warn' | 'error' {
    switch (severity) {
      case 'warning':
        return 'warn';
      case 'error':
      case 'critical':
        return 'error';
      default:
        return 'log';
    }
  }

  /**
   * Query audit logs (for compliance reporting)
   */
  async queryAuditLogs(filters: {
    tenantId: string;
    startDate: Date;
    endDate: Date;
    event?: PaymentAuditEvent;
    playerId?: string;
    transactionId?: string;
  }): Promise<AuditLogEntry[]> {
    // TODO: Implement audit log querying
    // This should query from persistent storage (database or log aggregation service)
    this.logger.warn('Audit log querying not yet implemented');
    return [];
  }
}
