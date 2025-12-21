import { Controller, Get, HttpStatus, HttpCode } from '@nestjs/common';
import { Public } from '@common/decorators/public.decorator';
import { HealthService } from './health.service';

@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * Basic liveness check - is the process running?
   * GET /health
   */
  @Get('health')
  @Public()
  @HttpCode(HttpStatus.OK)
  check() {
    return {
      status: 'ok',
      service: 'money-matrix',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * API versioned health check for Kubernetes probes
   * GET /api/v1/health
   */
  @Get('api/v1/health')
  @Public()
  @HttpCode(HttpStatus.OK)
  apiCheck() {
    return {
      status: 'ok',
      service: 'money-matrix',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Detailed health check with all dependencies
   * GET /health/detailed
   */
  @Get('health/detailed')
  @Public()
  @HttpCode(HttpStatus.OK)
  async detailedCheck() {
    return this.healthService.getDetailedHealth();
  }

  /**
   * Readiness check - is the service ready to accept traffic?
   * GET /health/ready
   */
  @Get('health/ready')
  @Public()
  async ready() {
    const health = await this.healthService.getReadiness();
    return health;
  }

  /**
   * Liveness check - is the process alive?
   * GET /health/live
   */
  @Get('health/live')
  @Public()
  @HttpCode(HttpStatus.OK)
  live() {
    return {
      status: 'live',
      service: 'money-matrix',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    };
  }

  /**
   * Circuit breaker status
   * GET /health/circuits
   */
  @Get('health/circuits')
  @Public()
  @HttpCode(HttpStatus.OK)
  async circuitStatus() {
    return this.healthService.getCircuitBreakerStatus();
  }
}
