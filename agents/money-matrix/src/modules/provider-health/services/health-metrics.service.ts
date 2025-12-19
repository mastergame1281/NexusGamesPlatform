import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ProviderHealthMetrics,
  MetricType,
  TimeWindow,
} from '../entities/provider-health-metrics.entity';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';
import Decimal from 'decimal.js';

export interface ProviderHealthSnapshot {
  providerId: string;
  providerName: string;
  providerCode: string;
  isHealthy: boolean;
  currentMetrics: {
    successRate: number;
    errorRate: number;
    avgResponseTime: number;
    totalRequests: number;
    throughput: number;
  };
  trends: {
    successRateTrend: 'up' | 'down' | 'stable';
    responseTimeTrend: 'up' | 'down' | 'stable';
  };
  lastUpdated: Date;
}

export interface MetricsAggregation {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  timeoutRequests: number;
  totalResponseTime: number;
  responseTimes: number[];
  errorCodes: Record<string, number>;
  totalAmount: Decimal;
}

@Injectable()
export class HealthMetricsService {
  private readonly logger = new Logger(HealthMetricsService.name);
  private metricsBuffer: Map<string, MetricsAggregation> = new Map();
  private readonly flushIntervalMs = 60000; // 1 minute

  constructor(
    @InjectRepository(ProviderHealthMetrics)
    private readonly metricsRepo: Repository<ProviderHealthMetrics>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    private readonly eventEmitter: EventEmitter2,
  ) {
    // Start periodic flush
    setInterval(() => this.flushMetrics(), this.flushIntervalMs);
  }

  /**
   * Record a transaction result for metrics
   */
  recordTransaction(
    providerId: string,
    success: boolean,
    responseTimeMs: number,
    amount: string,
    currency: string,
    errorCode?: string,
  ): void {
    const key = `${providerId}:${currency}`;
    let aggregation = this.metricsBuffer.get(key);

    if (!aggregation) {
      aggregation = {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        timeoutRequests: 0,
        totalResponseTime: 0,
        responseTimes: [],
        errorCodes: {},
        totalAmount: new Decimal(0),
      };
      this.metricsBuffer.set(key, aggregation);
    }

    aggregation.totalRequests++;
    aggregation.totalResponseTime += responseTimeMs;
    aggregation.responseTimes.push(responseTimeMs);
    aggregation.totalAmount = aggregation.totalAmount.plus(amount);

    if (success) {
      aggregation.successfulRequests++;
    } else {
      aggregation.failedRequests++;
      if (errorCode) {
        aggregation.errorCodes[errorCode] = (aggregation.errorCodes[errorCode] || 0) + 1;
      }
      if (errorCode === 'TIMEOUT') {
        aggregation.timeoutRequests++;
      }
    }

    // Emit real-time event for WebSocket
    this.eventEmitter.emit('provider.metrics.updated', {
      providerId,
      success,
      responseTimeMs,
      timestamp: new Date(),
    });
  }

  /**
   * Flush buffered metrics to database
   */
  private async flushMetrics(): Promise<void> {
    if (this.metricsBuffer.size === 0) return;

    const now = new Date();
    const windowStart = new Date(Math.floor(now.getTime() / 60000) * 60000); // Round to minute
    const windowEnd = new Date(windowStart.getTime() + 60000);

    for (const [key, aggregation] of this.metricsBuffer.entries()) {
      const [providerId, currency] = key.split(':');

      try {
        const percentiles = this.calculatePercentiles(aggregation.responseTimes);

        const metrics = this.metricsRepo.create({
          providerId,
          metricType: MetricType.SUCCESS_RATE,
          timeWindow: TimeWindow.ONE_MINUTE,
          windowStart,
          windowEnd,
          totalRequests: aggregation.totalRequests,
          successfulRequests: aggregation.successfulRequests,
          failedRequests: aggregation.failedRequests,
          timeoutRequests: aggregation.timeoutRequests,
          avgResponseTime: aggregation.totalRequests > 0
            ? (aggregation.totalResponseTime / aggregation.totalRequests).toFixed(2)
            : '0',
          minResponseTime: percentiles.min,
          maxResponseTime: percentiles.max,
          p50ResponseTime: percentiles.p50,
          p95ResponseTime: percentiles.p95,
          p99ResponseTime: percentiles.p99,
          successRate: aggregation.totalRequests > 0
            ? ((aggregation.successfulRequests / aggregation.totalRequests) * 100).toFixed(2)
            : '100',
          errorRate: aggregation.totalRequests > 0
            ? ((aggregation.failedRequests / aggregation.totalRequests) * 100).toFixed(2)
            : '0',
          timeoutRate: aggregation.totalRequests > 0
            ? ((aggregation.timeoutRequests / aggregation.totalRequests) * 100).toFixed(2)
            : '0',
          totalAmount: aggregation.totalAmount.toString(),
          currency,
          errorBreakdown: aggregation.errorCodes,
        });

        await this.metricsRepo.save(metrics);
      } catch (error) {
        this.logger.error(`Failed to flush metrics for ${key}: ${error.message}`);
      }
    }

    this.metricsBuffer.clear();
  }

  /**
   * Calculate percentiles from response times
   */
  private calculatePercentiles(times: number[]): {
    min: number;
    max: number;
    p50: number;
    p95: number;
    p99: number;
  } {
    if (times.length === 0) {
      return { min: 0, max: 0, p50: 0, p95: 0, p99: 0 };
    }

    const sorted = [...times].sort((a, b) => a - b);
    const len = sorted.length;

    return {
      min: sorted[0],
      max: sorted[len - 1],
      p50: sorted[Math.floor(len * 0.5)],
      p95: sorted[Math.floor(len * 0.95)],
      p99: sorted[Math.floor(len * 0.99)],
    };
  }

  /**
   * Get current health snapshot for a provider
   */
  async getProviderHealth(providerId: string): Promise<ProviderHealthSnapshot | null> {
    const provider = await this.providerRepo.findOne({ where: { id: providerId } });
    if (!provider) return null;

    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    // Get recent metrics
    const recentMetrics = await this.metricsRepo.find({
      where: {
        providerId,
        windowStart: MoreThanOrEqual(fiveMinutesAgo),
      },
      order: { windowStart: 'DESC' },
    });

    // Get hourly metrics for trend
    const hourlyMetrics = await this.metricsRepo.find({
      where: {
        providerId,
        windowStart: MoreThanOrEqual(oneHourAgo),
      },
      order: { windowStart: 'ASC' },
    });

    // Calculate current metrics
    const current = this.aggregateMetrics(recentMetrics);
    const trends = this.calculateTrends(hourlyMetrics);

    return {
      providerId,
      providerName: provider.name,
      providerCode: provider.code,
      isHealthy: current.successRate >= 95 && current.avgResponseTime < 5000,
      currentMetrics: current,
      trends,
      lastUpdated: new Date(),
    };
  }

  /**
   * Get health snapshots for all providers
   */
  async getAllProvidersHealth(): Promise<ProviderHealthSnapshot[]> {
    const providers = await this.providerRepo.find({ where: { isActive: true } });
    const snapshots: ProviderHealthSnapshot[] = [];

    for (const provider of providers) {
      const snapshot = await this.getProviderHealth(provider.id);
      if (snapshot) {
        snapshots.push(snapshot);
      }
    }

    return snapshots;
  }

  /**
   * Get metrics for a specific time range
   */
  async getMetrics(
    providerId: string,
    timeWindow: TimeWindow,
    fromDate: Date,
    toDate: Date,
  ): Promise<ProviderHealthMetrics[]> {
    return this.metricsRepo.find({
      where: {
        providerId,
        timeWindow,
        windowStart: Between(fromDate, toDate),
      },
      order: { windowStart: 'ASC' },
    });
  }

  /**
   * Aggregate metrics from multiple records
   */
  private aggregateMetrics(metrics: ProviderHealthMetrics[]): {
    successRate: number;
    errorRate: number;
    avgResponseTime: number;
    totalRequests: number;
    throughput: number;
  } {
    if (metrics.length === 0) {
      return {
        successRate: 100,
        errorRate: 0,
        avgResponseTime: 0,
        totalRequests: 0,
        throughput: 0,
      };
    }

    let totalRequests = 0;
    let successfulRequests = 0;
    let failedRequests = 0;
    let totalResponseTime = 0;

    for (const m of metrics) {
      totalRequests += m.totalRequests;
      successfulRequests += m.successfulRequests;
      failedRequests += m.failedRequests;
      totalResponseTime += parseFloat(m.avgResponseTime) * m.totalRequests;
    }

    const timeSpanMinutes = metrics.length;

    return {
      successRate: totalRequests > 0
        ? Math.round((successfulRequests / totalRequests) * 10000) / 100
        : 100,
      errorRate: totalRequests > 0
        ? Math.round((failedRequests / totalRequests) * 10000) / 100
        : 0,
      avgResponseTime: totalRequests > 0
        ? Math.round(totalResponseTime / totalRequests)
        : 0,
      totalRequests,
      throughput: timeSpanMinutes > 0
        ? Math.round(totalRequests / timeSpanMinutes)
        : 0,
    };
  }

  /**
   * Calculate trends from historical metrics
   */
  private calculateTrends(metrics: ProviderHealthMetrics[]): {
    successRateTrend: 'up' | 'down' | 'stable';
    responseTimeTrend: 'up' | 'down' | 'stable';
  } {
    if (metrics.length < 10) {
      return { successRateTrend: 'stable', responseTimeTrend: 'stable' };
    }

    const halfIndex = Math.floor(metrics.length / 2);
    const firstHalf = metrics.slice(0, halfIndex);
    const secondHalf = metrics.slice(halfIndex);

    const firstSuccessRate = this.aggregateMetrics(firstHalf).successRate;
    const secondSuccessRate = this.aggregateMetrics(secondHalf).successRate;

    const firstResponseTime = this.aggregateMetrics(firstHalf).avgResponseTime;
    const secondResponseTime = this.aggregateMetrics(secondHalf).avgResponseTime;

    const threshold = 5; // 5% change threshold

    return {
      successRateTrend: secondSuccessRate > firstSuccessRate + threshold
        ? 'up'
        : secondSuccessRate < firstSuccessRate - threshold
        ? 'down'
        : 'stable',
      responseTimeTrend: secondResponseTime > firstResponseTime * 1.2
        ? 'up'
        : secondResponseTime < firstResponseTime * 0.8
        ? 'down'
        : 'stable',
    };
  }

  /**
   * Aggregate metrics periodically (5min, 1hr, 24hr windows)
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async aggregateFiveMinuteMetrics(): Promise<void> {
    await this.aggregateMetricsForWindow(TimeWindow.FIVE_MINUTES, 5);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async aggregateHourlyMetrics(): Promise<void> {
    await this.aggregateMetricsForWindow(TimeWindow.ONE_HOUR, 60);
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async aggregateDailyMetrics(): Promise<void> {
    await this.aggregateMetricsForWindow(TimeWindow.TWENTY_FOUR_HOURS, 1440);
  }

  private async aggregateMetricsForWindow(
    targetWindow: TimeWindow,
    minutesDuration: number,
  ): Promise<void> {
    const now = new Date();
    const windowEnd = new Date(Math.floor(now.getTime() / (minutesDuration * 60000)) * minutesDuration * 60000);
    const windowStart = new Date(windowEnd.getTime() - minutesDuration * 60000);

    const providers = await this.providerRepo.find({ where: { isActive: true } });

    for (const provider of providers) {
      try {
        const sourceMetrics = await this.metricsRepo.find({
          where: {
            providerId: provider.id,
            timeWindow: TimeWindow.ONE_MINUTE,
            windowStart: Between(windowStart, windowEnd),
          },
        });

        if (sourceMetrics.length === 0) continue;

        const aggregated = this.aggregateMetricsRecords(sourceMetrics, windowStart, windowEnd);

        const existing = await this.metricsRepo.findOne({
          where: {
            providerId: provider.id,
            timeWindow: targetWindow,
            windowStart,
          },
        });

        if (existing) {
          Object.assign(existing, aggregated);
          await this.metricsRepo.save(existing);
        } else {
          const metrics = this.metricsRepo.create({
            providerId: provider.id,
            timeWindow: targetWindow,
            ...aggregated,
          });
          await this.metricsRepo.save(metrics);
        }
      } catch (error) {
        this.logger.error(`Failed to aggregate ${targetWindow} metrics for ${provider.code}: ${error.message}`);
      }
    }
  }

  private aggregateMetricsRecords(
    metrics: ProviderHealthMetrics[],
    windowStart: Date,
    windowEnd: Date,
  ): Partial<ProviderHealthMetrics> {
    let totalRequests = 0;
    let successfulRequests = 0;
    let failedRequests = 0;
    let timeoutRequests = 0;
    let totalResponseTime = 0;
    let minResponse = Infinity;
    let maxResponse = 0;
    const allResponseTimes: number[] = [];
    const errorBreakdown: Record<string, number> = {};
    let totalAmount = new Decimal(0);
    let currency = 'USD';

    for (const m of metrics) {
      totalRequests += m.totalRequests;
      successfulRequests += m.successfulRequests;
      failedRequests += m.failedRequests;
      timeoutRequests += m.timeoutRequests;
      totalResponseTime += parseFloat(m.avgResponseTime) * m.totalRequests;

      if (m.minResponseTime && m.minResponseTime < minResponse) {
        minResponse = m.minResponseTime;
      }
      if (m.maxResponseTime && m.maxResponseTime > maxResponse) {
        maxResponse = m.maxResponseTime;
      }

      if (m.p50ResponseTime) allResponseTimes.push(m.p50ResponseTime);

      if (m.errorBreakdown) {
        for (const [code, count] of Object.entries(m.errorBreakdown)) {
          errorBreakdown[code] = (errorBreakdown[code] || 0) + count;
        }
      }

      totalAmount = totalAmount.plus(m.totalAmount || 0);
      currency = m.currency || currency;
    }

    return {
      windowStart,
      windowEnd,
      metricType: MetricType.SUCCESS_RATE,
      totalRequests,
      successfulRequests,
      failedRequests,
      timeoutRequests,
      avgResponseTime: totalRequests > 0
        ? (totalResponseTime / totalRequests).toFixed(2)
        : '0',
      minResponseTime: minResponse === Infinity ? undefined : minResponse,
      maxResponseTime: maxResponse === 0 ? undefined : maxResponse,
      successRate: totalRequests > 0
        ? ((successfulRequests / totalRequests) * 100).toFixed(2)
        : '100',
      errorRate: totalRequests > 0
        ? ((failedRequests / totalRequests) * 100).toFixed(2)
        : '0',
      timeoutRate: totalRequests > 0
        ? ((timeoutRequests / totalRequests) * 100).toFixed(2)
        : '0',
      totalAmount: totalAmount.toString(),
      currency,
      errorBreakdown,
    };
  }

  /**
   * Clean up old metrics (keep 7 days of 1-minute, 30 days of others)
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupOldMetrics(): Promise<void> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    await this.metricsRepo.delete({
      timeWindow: TimeWindow.ONE_MINUTE,
      windowStart: LessThanOrEqual(sevenDaysAgo),
    });

    await this.metricsRepo.delete({
      timeWindow: TimeWindow.FIVE_MINUTES,
      windowStart: LessThanOrEqual(thirtyDaysAgo),
    });

    this.logger.log('Cleaned up old metrics');
  }
}
