import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdapterService } from '../adapter/adapter.service';

@ApiTags('health')
@Controller()
export class HealthController {
  constructor(private adapterService: AdapterService) {}

  @Get('health')
  @ApiOperation({ summary: 'Service health check' })
  async healthCheck() {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString()
    };
  }

  @Get('api/v1/health')
  @ApiOperation({ summary: 'API versioned health check for K8s probes' })
  async apiHealthCheck() {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString()
    };
  }

  @Get('health/providers')
  @ApiOperation({ summary: 'Provider health status' })
  async providerHealth() {
    const healthStatus = await this.adapterService.healthCheckAll();
    const circuitStates = this.adapterService.getCircuitStates();

    return {
      providers: Object.keys(healthStatus).map(providerId => ({
        providerId,
        healthy: healthStatus[providerId],
        circuitState: circuitStates[providerId]
      }))
    };
  }
}
