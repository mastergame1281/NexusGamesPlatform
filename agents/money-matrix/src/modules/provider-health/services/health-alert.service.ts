import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  HealthAlert,
  AlertType,
  AlertSeverity,
  AlertStatus,
} from '../entities/health-alert.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { v4 as uuidv4 } from 'uuid';

export interface AlertThresholds {
  successRateWarning: number;
  successRateCritical: number;
  responseTimeWarning: number;
  responseTimeCritical: number;
  errorSpikeThreshold: number;
  timeoutSpikeThreshold: number;
}

const DEFAULT_THRESHOLDS: AlertThresholds = {
  successRateWarning: 95,
  successRateCritical: 90,
  responseTimeWarning: 3000,
  responseTimeCritical: 5000,
  errorSpikeThreshold: 10,
  timeoutSpikeThreshold: 5,
};

@Injectable()
export class HealthAlertService {
  private readonly logger = new Logger(HealthAlertService.name);
  private thresholds: Map<string, AlertThresholds> = new Map();

  constructor(
    @InjectRepository(HealthAlert)
    private readonly alertRepo: Repository<HealthAlert>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    private readonly eventEmitter: EventEmitter2,
    private readonly kafkaProducer: KafkaProducerService,
  ) {
    this.setupEventListeners();
  }

  /**
   * Setup event listeners for automatic alert generation
   */
  private setupEventListeners(): void {
    this.eventEmitter.on('circuit.opened', async (data) => {
      await this.createAlert(data.providerId, AlertType.CIRCUIT_OPENED, AlertSeverity.CRITICAL, {
        reason: data.reason,
        failureCount: data.failureCount,
        nextRetryAt: data.nextRetryAt,
      });
    });

    this.eventEmitter.on('circuit.half_open', async (data) => {
      await this.createAlert(data.providerId, AlertType.CIRCUIT_HALF_OPEN, AlertSeverity.WARNING);
    });

    this.eventEmitter.on('circuit.closed', async (data) => {
      // Auto-resolve circuit opened alerts
      await this.autoResolveAlerts(data.providerId, [
        AlertType.CIRCUIT_OPENED,
        AlertType.CIRCUIT_HALF_OPEN,
        AlertType.PROVIDER_DOWN,
      ]);

      await this.createAlert(data.providerId, AlertType.CIRCUIT_CLOSED, AlertSeverity.INFO);
    });
  }

  /**
   * Get thresholds for a provider
   */
  getThresholds(providerId: string): AlertThresholds {
    return this.thresholds.get(providerId) || DEFAULT_THRESHOLDS;
  }

  /**
   * Set custom thresholds for a provider
   */
  setThresholds(providerId: string, thresholds: Partial<AlertThresholds>): void {
    const current = this.getThresholds(providerId);
    this.thresholds.set(providerId, { ...current, ...thresholds });
  }

  /**
   * Create a new alert
   */
  async createAlert(
    providerId: string,
    type: AlertType,
    severity: AlertSeverity,
    metrics?: {
      thresholdValue?: number;
      actualValue?: number;
      reason?: string;
      failureCount?: number;
      nextRetryAt?: Date;
    },
  ): Promise<HealthAlert> {
    const provider = await this.providerRepo.findOne({ where: { id: providerId } });

    // Check for duplicate active alerts
    const existingAlert = await this.alertRepo.findOne({
      where: {
        providerId,
        type,
        status: In([AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED]),
      },
    });

    if (existingAlert) {
      this.logger.debug(`Alert already exists for ${providerId}/${type}`);
      return existingAlert;
    }

    const alert = this.alertRepo.create({
      providerId,
      providerName: provider?.name || providerId,
      alertReference: `ALT-${uuidv4().substring(0, 8).toUpperCase()}`,
      type,
      severity,
      status: AlertStatus.ACTIVE,
      title: this.generateAlertTitle(type, provider?.name || providerId),
      message: this.generateAlertMessage(type, provider?.name || providerId, metrics),
      thresholdValue: metrics?.thresholdValue?.toString(),
      actualValue: metrics?.actualValue?.toString(),
      triggeredAt: new Date(),
      relatedMetrics: metrics as any,
    });

    const saved = await this.alertRepo.save(alert);

    // Emit event
    this.eventEmitter.emit('alert.created', {
      alertId: saved.id,
      providerId,
      type,
      severity,
    });

    // Send notification for warning and above
    if (severity !== AlertSeverity.INFO) {
      await this.sendAlertNotification(saved);
    }

    this.logger.log(`Created ${severity} alert ${saved.alertReference} for ${providerId}: ${type}`);

    return saved;
  }

  /**
   * Check metrics and trigger alerts
   */
  async checkMetricsAndAlert(
    providerId: string,
    metrics: {
      successRate: number;
      errorRate: number;
      avgResponseTime: number;
      totalRequests: number;
      failedRequests: number;
      timeoutRequests: number;
    },
  ): Promise<void> {
    const thresholds = this.getThresholds(providerId);

    // Success rate alerts
    if (metrics.successRate < thresholds.successRateCritical) {
      await this.createAlert(providerId, AlertType.SUCCESS_RATE_LOW, AlertSeverity.CRITICAL, {
        thresholdValue: thresholds.successRateCritical,
        actualValue: metrics.successRate,
      });
    } else if (metrics.successRate < thresholds.successRateWarning) {
      await this.createAlert(providerId, AlertType.SUCCESS_RATE_LOW, AlertSeverity.WARNING, {
        thresholdValue: thresholds.successRateWarning,
        actualValue: metrics.successRate,
      });
    } else {
      // Auto-resolve if recovered
      await this.autoResolveAlerts(providerId, [AlertType.SUCCESS_RATE_LOW]);
    }

    // Response time alerts
    if (metrics.avgResponseTime > thresholds.responseTimeCritical) {
      await this.createAlert(providerId, AlertType.RESPONSE_TIME_HIGH, AlertSeverity.CRITICAL, {
        thresholdValue: thresholds.responseTimeCritical,
        actualValue: metrics.avgResponseTime,
      });
    } else if (metrics.avgResponseTime > thresholds.responseTimeWarning) {
      await this.createAlert(providerId, AlertType.RESPONSE_TIME_HIGH, AlertSeverity.WARNING, {
        thresholdValue: thresholds.responseTimeWarning,
        actualValue: metrics.avgResponseTime,
      });
    } else {
      await this.autoResolveAlerts(providerId, [AlertType.RESPONSE_TIME_HIGH]);
    }

    // Error spike alert
    if (metrics.failedRequests >= thresholds.errorSpikeThreshold) {
      await this.createAlert(providerId, AlertType.ERROR_SPIKE, AlertSeverity.WARNING, {
        thresholdValue: thresholds.errorSpikeThreshold,
        actualValue: metrics.failedRequests,
      });
    }

    // Timeout spike alert
    if (metrics.timeoutRequests >= thresholds.timeoutSpikeThreshold) {
      await this.createAlert(providerId, AlertType.TIMEOUT_SPIKE, AlertSeverity.WARNING, {
        thresholdValue: thresholds.timeoutSpikeThreshold,
        actualValue: metrics.timeoutRequests,
      });
    }
  }

  /**
   * Auto-resolve alerts of specific types
   */
  private async autoResolveAlerts(
    providerId: string,
    types: AlertType[],
  ): Promise<void> {
    const alerts = await this.alertRepo.find({
      where: {
        providerId,
        type: In(types),
        status: In([AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED]),
      },
    });

    for (const alert of alerts) {
      alert.status = AlertStatus.RESOLVED;
      alert.resolvedAt = new Date();
      alert.autoResolved = true;
      await this.alertRepo.save(alert);

      this.logger.log(`Auto-resolved alert ${alert.alertReference}`);
    }
  }

  /**
   * Acknowledge an alert
   */
  async acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<HealthAlert> {
    const alert = await this.alertRepo.findOne({ where: { id: alertId } });

    if (!alert) {
      throw new NotFoundException(`Alert ${alertId} not found`);
    }

    if (alert.status !== AlertStatus.ACTIVE) {
      return alert;
    }

    alert.status = AlertStatus.ACKNOWLEDGED;
    alert.acknowledgedAt = new Date();
    alert.acknowledgedBy = acknowledgedBy;

    return this.alertRepo.save(alert);
  }

  /**
   * Resolve an alert
   */
  async resolveAlert(alertId: string, resolvedBy: string): Promise<HealthAlert> {
    const alert = await this.alertRepo.findOne({ where: { id: alertId } });

    if (!alert) {
      throw new NotFoundException(`Alert ${alertId} not found`);
    }

    if (alert.status === AlertStatus.RESOLVED) {
      return alert;
    }

    alert.status = AlertStatus.RESOLVED;
    alert.resolvedAt = new Date();
    alert.resolvedBy = resolvedBy;

    return this.alertRepo.save(alert);
  }

  /**
   * Suppress an alert
   */
  async suppressAlert(
    alertId: string,
    suppressedBy: string,
    durationMinutes: number,
    reason: string,
  ): Promise<HealthAlert> {
    const alert = await this.alertRepo.findOne({ where: { id: alertId } });

    if (!alert) {
      throw new NotFoundException(`Alert ${alertId} not found`);
    }

    alert.status = AlertStatus.SUPPRESSED;
    alert.suppressedBy = suppressedBy;
    alert.suppressedUntil = new Date(Date.now() + durationMinutes * 60 * 1000);
    alert.suppressionReason = reason;

    return this.alertRepo.save(alert);
  }

  /**
   * Get active alerts
   */
  async getActiveAlerts(providerId?: string): Promise<HealthAlert[]> {
    const where: any = {
      status: In([AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED]),
    };

    if (providerId) {
      where.providerId = providerId;
    }

    return this.alertRepo.find({
      where,
      order: { severity: 'DESC', triggeredAt: 'DESC' },
    });
  }

  /**
   * Get alert history
   */
  async getAlertHistory(
    providerId?: string,
    limit = 100,
  ): Promise<HealthAlert[]> {
    const where: any = {};

    if (providerId) {
      where.providerId = providerId;
    }

    return this.alertRepo.find({
      where,
      order: { triggeredAt: 'DESC' },
      take: limit,
    });
  }

  /**
   * Get alert statistics
   */
  async getAlertStats(): Promise<{
    activeCount: number;
    bySeverity: Record<AlertSeverity, number>;
    byType: Record<AlertType, number>;
    avgResolutionTimeMinutes: number;
  }> {
    const activeAlerts = await this.alertRepo.find({
      where: { status: In([AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED]) },
    });

    const bySeverity = Object.values(AlertSeverity).reduce((acc, severity) => {
      acc[severity] = activeAlerts.filter(a => a.severity === severity).length;
      return acc;
    }, {} as Record<AlertSeverity, number>);

    const byType = Object.values(AlertType).reduce((acc, type) => {
      acc[type] = activeAlerts.filter(a => a.type === type).length;
      return acc;
    }, {} as Record<AlertType, number>);

    // Calculate average resolution time from recently resolved
    const recentlyResolved = await this.alertRepo.find({
      where: {
        status: AlertStatus.RESOLVED,
        resolvedAt: LessThan(new Date()),
      },
      order: { resolvedAt: 'DESC' },
      take: 100,
    });

    let avgResolutionTimeMinutes = 0;
    if (recentlyResolved.length > 0) {
      const totalMinutes = recentlyResolved.reduce((sum, alert) => {
        if (alert.resolvedAt && alert.triggeredAt) {
          return sum + (alert.resolvedAt.getTime() - alert.triggeredAt.getTime()) / (1000 * 60);
        }
        return sum;
      }, 0);
      avgResolutionTimeMinutes = Math.round(totalMinutes / recentlyResolved.length);
    }

    return {
      activeCount: activeAlerts.length,
      bySeverity,
      byType,
      avgResolutionTimeMinutes,
    };
  }

  /**
   * Send notification for alert
   */
  private async sendAlertNotification(alert: HealthAlert): Promise<void> {
    try {
      await this.kafkaProducer.emit('notifications.internal', alert.id, {
        type: 'HEALTH_ALERT',
        title: alert.title,
        message: alert.message,
        data: {
          alertId: alert.id,
          alertReference: alert.alertReference,
          providerId: alert.providerId,
          type: alert.type,
          severity: alert.severity,
          thresholdValue: alert.thresholdValue,
          actualValue: alert.actualValue,
        },
        priority: alert.severity === AlertSeverity.CRITICAL ? 'high' : 'medium',
        timestamp: new Date().toISOString(),
      });

      alert.notificationsSent = alert.notificationsSent || [];
      alert.notificationsSent.push({
        channel: 'kafka',
        sentAt: new Date(),
        recipient: 'internal',
        status: 'sent',
      });

      await this.alertRepo.save(alert);
    } catch (error) {
      this.logger.error(`Failed to send alert notification: ${error.message}`);
    }
  }

  /**
   * Generate alert title
   */
  private generateAlertTitle(type: AlertType, providerName: string): string {
    const titles: Record<AlertType, string> = {
      [AlertType.SUCCESS_RATE_LOW]: `Low Success Rate: ${providerName}`,
      [AlertType.RESPONSE_TIME_HIGH]: `High Response Time: ${providerName}`,
      [AlertType.ERROR_SPIKE]: `Error Spike: ${providerName}`,
      [AlertType.CIRCUIT_OPENED]: `Circuit Opened: ${providerName}`,
      [AlertType.CIRCUIT_HALF_OPEN]: `Circuit Half-Open: ${providerName}`,
      [AlertType.CIRCUIT_CLOSED]: `Circuit Recovered: ${providerName}`,
      [AlertType.PROVIDER_DOWN]: `Provider Down: ${providerName}`,
      [AlertType.PROVIDER_RECOVERED]: `Provider Recovered: ${providerName}`,
      [AlertType.THROUGHPUT_LOW]: `Low Throughput: ${providerName}`,
      [AlertType.TIMEOUT_SPIKE]: `Timeout Spike: ${providerName}`,
    };

    return titles[type] || `Alert: ${providerName}`;
  }

  /**
   * Generate alert message
   */
  private generateAlertMessage(
    type: AlertType,
    providerName: string,
    metrics?: any,
  ): string {
    switch (type) {
      case AlertType.SUCCESS_RATE_LOW:
        return `${providerName} success rate dropped to ${metrics?.actualValue?.toFixed(2)}% (threshold: ${metrics?.thresholdValue}%)`;

      case AlertType.RESPONSE_TIME_HIGH:
        return `${providerName} average response time increased to ${metrics?.actualValue}ms (threshold: ${metrics?.thresholdValue}ms)`;

      case AlertType.ERROR_SPIKE:
        return `${providerName} experienced ${metrics?.actualValue} errors in the last window`;

      case AlertType.CIRCUIT_OPENED:
        return `Circuit breaker opened for ${providerName}: ${metrics?.reason || 'Failure threshold reached'}`;

      case AlertType.CIRCUIT_HALF_OPEN:
        return `Circuit breaker for ${providerName} is testing recovery`;

      case AlertType.CIRCUIT_CLOSED:
        return `Circuit breaker for ${providerName} has recovered and is now closed`;

      case AlertType.TIMEOUT_SPIKE:
        return `${providerName} experienced ${metrics?.actualValue} timeouts in the last window`;

      default:
        return `Health alert for ${providerName}`;
    }
  }

  /**
   * Clean up old resolved alerts
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async cleanupOldAlerts(): Promise<void> {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const result = await this.alertRepo.delete({
      status: AlertStatus.RESOLVED,
      resolvedAt: LessThan(thirtyDaysAgo),
    });

    if (result.affected && result.affected > 0) {
      this.logger.log(`Cleaned up ${result.affected} old alerts`);
    }
  }
}
