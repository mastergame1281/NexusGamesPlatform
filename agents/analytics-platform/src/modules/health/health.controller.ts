import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('health')
@Controller()
export class HealthController {
  @Get('health')
  @ApiOperation({ summary: 'Health check' })
  check() {
    return {
      status: 'healthy',
      service: 'analytics-platform',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('api/v1/health')
  @ApiOperation({ summary: 'API versioned health check for K8s probes' })
  apiCheck() {
    return {
      status: 'healthy',
      service: 'analytics-platform',
      timestamp: new Date().toISOString(),
    };
  }
}
