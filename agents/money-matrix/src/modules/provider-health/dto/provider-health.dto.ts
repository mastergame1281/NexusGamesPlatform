import { IsString, IsEnum, IsOptional, IsNumber, IsDate, IsBoolean, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TimeWindow } from '../entities/provider-health-metrics.entity';
import { CircuitState } from '../entities/circuit-breaker-state.entity';
import { AlertStatus, AlertType, AlertSeverity } from '../entities/health-alert.entity';

export class GetMetricsDto {
  @ApiProperty()
  @IsString()
  providerId: string;

  @ApiPropertyOptional({ enum: TimeWindow, default: TimeWindow.ONE_HOUR })
  @IsOptional()
  @IsEnum(TimeWindow)
  timeWindow?: TimeWindow;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  fromDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  toDate?: Date;
}

export class UpdateCircuitConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  failureThreshold?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  successThreshold?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1000)
  @Max(300000)
  timeoutMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  halfOpenMaxRequests?: number;
}

export class ForceCircuitDto {
  @ApiProperty()
  @IsString()
  reason: string;
}

export class AcknowledgeAlertDto {
  @ApiProperty()
  @IsString()
  acknowledgedBy: string;
}

export class ResolveAlertDto {
  @ApiProperty()
  @IsString()
  resolvedBy: string;
}

export class SuppressAlertDto {
  @ApiProperty()
  @IsString()
  suppressedBy: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  @Max(1440)
  durationMinutes: number;

  @ApiProperty()
  @IsString()
  reason: string;
}

export class SetThresholdsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  successRateWarning?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  successRateCritical?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(60000)
  responseTimeWarning?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(100)
  @Max(60000)
  responseTimeCritical?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  errorSpikeThreshold?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  timeoutSpikeThreshold?: number;
}

export class AlertFilterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  providerId?: string;

  @ApiPropertyOptional({ enum: AlertStatus })
  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @ApiPropertyOptional({ enum: AlertSeverity })
  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @ApiPropertyOptional({ enum: AlertType })
  @IsOptional()
  @IsEnum(AlertType)
  type?: AlertType;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1)
  @Max(500)
  limit?: number;
}

// Response DTOs
export class ProviderHealthDto {
  @ApiProperty()
  providerId: string;

  @ApiProperty()
  providerName: string;

  @ApiProperty()
  providerCode: string;

  @ApiProperty()
  isHealthy: boolean;

  @ApiProperty()
  currentMetrics: {
    successRate: number;
    errorRate: number;
    avgResponseTime: number;
    totalRequests: number;
    throughput: number;
  };

  @ApiProperty()
  trends: {
    successRateTrend: 'up' | 'down' | 'stable';
    responseTimeTrend: 'up' | 'down' | 'stable';
  };

  @ApiProperty()
  lastUpdated: Date;
}

export class CircuitBreakerStateDto {
  @ApiProperty()
  providerId: string;

  @ApiProperty({ enum: CircuitState })
  state: CircuitState;

  @ApiProperty()
  failureCount: number;

  @ApiProperty()
  successCount: number;

  @ApiPropertyOptional()
  lastFailureAt?: Date;

  @ApiPropertyOptional()
  lastSuccessAt?: Date;

  @ApiPropertyOptional()
  nextRetryAt?: Date;

  @ApiProperty()
  failureThreshold: number;

  @ApiProperty()
  successThreshold: number;

  @ApiProperty()
  timeoutMs: number;
}

export class AlertStatsDto {
  @ApiProperty()
  activeCount: number;

  @ApiProperty()
  bySeverity: Record<AlertSeverity, number>;

  @ApiProperty()
  byType: Record<AlertType, number>;

  @ApiProperty()
  avgResolutionTimeMinutes: number;
}

export class DashboardSummaryDto {
  @ApiProperty()
  totalProviders: number;

  @ApiProperty()
  healthyProviders: number;

  @ApiProperty()
  unhealthyProviders: number;

  @ApiProperty()
  activeAlerts: number;

  @ApiProperty({ type: [ProviderHealthDto] })
  providers: ProviderHealthDto[];

  @ApiProperty()
  alertStats: AlertStatsDto;
}
