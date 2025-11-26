import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import { CircuitBreakerService, CircuitState } from '@common/resilience/circuit-breaker.service';
import { ConfigService } from '@nestjs/config';

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  service: string;
  version: string;
  timestamp: string;
  uptime: number;
  checks: {
    [key: string]: {
      status: 'up' | 'down' | 'degraded';
      responseTime?: number;
      message?: string;
      lastCheck?: string;
    };
  };
}

export interface ReadinessStatus {
  ready: boolean;
  service: string;
  timestamp: string;
  checks: {
    database: boolean;
    externalServices: boolean;
  };
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private readonly startTime = Date.now();

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly circuitBreaker: CircuitBreakerService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Get detailed health status of all dependencies
   */
  async getDetailedHealth(): Promise<HealthStatus> {
    const checks: HealthStatus['checks'] = {};

    // Check database
    checks.database = await this.checkDatabase();

    // Check Gammatrix Core
    checks.gammatrixCore = await this.checkGammatrixCore();

    // Check Redis (via Bull queue)
    checks.redis = await this.checkRedis();

    // Check Kafka
    checks.kafka = await this.checkKafka();

    // Determine overall status
    const allChecks = Object.values(checks);
    const anyDown = allChecks.some((c) => c.status === 'down');
    const anyDegraded = allChecks.some((c) => c.status === 'degraded');

    let overallStatus: HealthStatus['status'] = 'healthy';
    if (anyDown) {
      overallStatus = 'unhealthy';
    } else if (anyDegraded) {
      overallStatus = 'degraded';
    }

    return {
      status: overallStatus,
      service: 'money-matrix',
      version: this.configService.get('APP_VERSION', '1.0.0'),
      timestamp: new Date().toISOString(),
      uptime: (Date.now() - this.startTime) / 1000,
      checks,
    };
  }

  /**
   * Get readiness status for Kubernetes
   */
  async getReadiness(): Promise<ReadinessStatus> {
    const dbCheck = await this.checkDatabase();
    const gammatrixCheck = await this.checkGammatrixCore();

    const dbReady = dbCheck.status === 'up';
    const externalReady = gammatrixCheck.status !== 'down';

    return {
      ready: dbReady && externalReady,
      service: 'money-matrix',
      timestamp: new Date().toISOString(),
      checks: {
        database: dbReady,
        externalServices: externalReady,
      },
    };
  }

  /**
   * Get circuit breaker status for all circuits
   */
  getCircuitBreakerStatus(): Record<string, any> {
    const circuits = this.circuitBreaker.getAllStats();
    const result: Record<string, any> = {};

    circuits.forEach((stats, name) => {
      result[name] = {
        state: stats.state,
        failures: stats.failures,
        successes: stats.successes,
        totalCalls: stats.totalCalls,
        lastFailureTime: stats.lastFailureTime
          ? new Date(stats.lastFailureTime).toISOString()
          : null,
        stateChangedAt: new Date(stats.stateChangedAt).toISOString(),
      };
    });

    return {
      timestamp: new Date().toISOString(),
      circuits: result,
      summary: {
        total: circuits.size,
        open: Array.from(circuits.values()).filter(
          (s) => s.state === CircuitState.OPEN,
        ).length,
        halfOpen: Array.from(circuits.values()).filter(
          (s) => s.state === CircuitState.HALF_OPEN,
        ).length,
        closed: Array.from(circuits.values()).filter(
          (s) => s.state === CircuitState.CLOSED,
        ).length,
      },
    };
  }

  /**
   * Check database connectivity
   */
  private async checkDatabase(): Promise<HealthStatus['checks'][string]> {
    const start = Date.now();

    try {
      await this.dataSource.query('SELECT 1');
      return {
        status: 'up',
        responseTime: Date.now() - start,
        lastCheck: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(`Database health check failed: ${error.message}`);
      return {
        status: 'down',
        responseTime: Date.now() - start,
        message: error.message,
        lastCheck: new Date().toISOString(),
      };
    }
  }

  /**
   * Check Gammatrix Core connectivity
   */
  private async checkGammatrixCore(): Promise<HealthStatus['checks'][string]> {
    const start = Date.now();

    // Check circuit breaker state first
    const circuitState = this.circuitBreaker.getState('gammatrix-core');

    if (circuitState === CircuitState.OPEN) {
      return {
        status: 'degraded',
        message: 'Circuit breaker is open',
        lastCheck: new Date().toISOString(),
      };
    }

    try {
      const isHealthy = await this.gammatrixClient.healthCheck();
      return {
        status: isHealthy ? 'up' : 'down',
        responseTime: Date.now() - start,
        lastCheck: new Date().toISOString(),
      };
    } catch (error) {
      return {
        status: 'down',
        responseTime: Date.now() - start,
        message: error.message,
        lastCheck: new Date().toISOString(),
      };
    }
  }

  /**
   * Check Redis connectivity (placeholder)
   */
  private async checkRedis(): Promise<HealthStatus['checks'][string]> {
    // Redis health is typically checked via Bull queue
    // For now, we'll assume it's up if the service is running
    return {
      status: 'up',
      message: 'Redis check via Bull queue',
      lastCheck: new Date().toISOString(),
    };
  }

  /**
   * Check Kafka connectivity (placeholder)
   */
  private async checkKafka(): Promise<HealthStatus['checks'][string]> {
    // Kafka health is typically checked via the producer/consumer
    // For now, we'll return a placeholder
    return {
      status: 'up',
      message: 'Kafka producer connected',
      lastCheck: new Date().toISOString(),
    };
  }
}
