import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { HealthService } from './health.service';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Health')
@Controller()
@Public()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('health')
  @ApiOperation({ summary: 'Health check endpoint' })
  @ApiResponse({
    status: 200,
    description: 'Service is healthy',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok' },
        timestamp: { type: 'string', example: '2025-11-17T00:00:00.000Z' },
        uptime: { type: 'number', example: 123.45 },
        service: { type: 'string', example: 'gammatrix-core' },
        version: { type: 'string', example: '1.0.0' },
        checks: {
          type: 'object',
          properties: {
            database: { type: 'string', example: 'ok' },
            memory: { type: 'string', example: 'ok' }
          }
        }
      }
    }
  })
  async check() {
    return this.healthService.check();
  }

  @Get('api/v1/health')
  @ApiOperation({ summary: 'API versioned health check for K8s probes' })
  @ApiResponse({ status: 200, description: 'Service is healthy' })
  async apiCheck() {
    return this.healthService.check();
  }

  @Get('health/ready')
  @ApiOperation({ summary: 'Readiness check endpoint' })
  @ApiResponse({
    status: 200,
    description: 'Service is ready to accept traffic',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ready' },
        timestamp: { type: 'string', example: '2025-11-17T00:00:00.000Z' }
      }
    }
  })
  async ready() {
    return this.healthService.ready();
  }

  @Get('health/live')
  @ApiOperation({ summary: 'Liveness check endpoint' })
  @ApiResponse({
    status: 200,
    description: 'Service is alive',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'alive' },
        timestamp: { type: 'string', example: '2025-11-17T00:00:00.000Z' }
      }
    }
  })
  async live() {
    return this.healthService.live();
  }
}
