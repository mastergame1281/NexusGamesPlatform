import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum MetricType {
  SUCCESS_RATE = 'success_rate',
  ERROR_RATE = 'error_rate',
  RESPONSE_TIME = 'response_time',
  THROUGHPUT = 'throughput',
  AVAILABILITY = 'availability',
}

export enum TimeWindow {
  ONE_MINUTE = '1m',
  FIVE_MINUTES = '5m',
  ONE_HOUR = '1h',
  TWENTY_FOUR_HOURS = '24h',
}

@Entity('provider_health_metrics')
@Index(['providerId', 'metricType', 'windowStart'])
@Index(['windowStart'])
export class ProviderHealthMetrics extends BaseEntity {
  @Column({ name: 'provider_id' })
  @Index()
  providerId: string;

  @Column({
    name: 'metric_type',
    type: 'enum',
    enum: MetricType,
  })
  metricType: MetricType;

  @Column({
    name: 'time_window',
    type: 'enum',
    enum: TimeWindow,
  })
  timeWindow: TimeWindow;

  @Column({ name: 'window_start', type: 'timestamp' })
  windowStart: Date;

  @Column({ name: 'window_end', type: 'timestamp' })
  windowEnd: Date;

  // Counts
  @Column({ name: 'total_requests', type: 'int', default: 0 })
  totalRequests: number;

  @Column({ name: 'successful_requests', type: 'int', default: 0 })
  successfulRequests: number;

  @Column({ name: 'failed_requests', type: 'int', default: 0 })
  failedRequests: number;

  @Column({ name: 'timeout_requests', type: 'int', default: 0 })
  timeoutRequests: number;

  // Response time metrics (milliseconds)
  @Column({ name: 'avg_response_time', type: 'decimal', precision: 10, scale: 2, default: 0 })
  avgResponseTime: string;

  @Column({ name: 'min_response_time', type: 'int', nullable: true })
  minResponseTime: number;

  @Column({ name: 'max_response_time', type: 'int', nullable: true })
  maxResponseTime: number;

  @Column({ name: 'p50_response_time', type: 'int', nullable: true })
  p50ResponseTime: number;

  @Column({ name: 'p95_response_time', type: 'int', nullable: true })
  p95ResponseTime: number;

  @Column({ name: 'p99_response_time', type: 'int', nullable: true })
  p99ResponseTime: number;

  // Rates (percentage)
  @Column({ name: 'success_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  successRate: string;

  @Column({ name: 'error_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  errorRate: string;

  @Column({ name: 'timeout_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  timeoutRate: string;

  // Amount processed
  @Column({ name: 'total_amount', type: 'decimal', precision: 18, scale: 8, default: 0 })
  totalAmount: string;

  @Column()
  currency: string;

  // Error breakdown
  @Column({ name: 'error_breakdown', type: 'jsonb', nullable: true })
  errorBreakdown: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
