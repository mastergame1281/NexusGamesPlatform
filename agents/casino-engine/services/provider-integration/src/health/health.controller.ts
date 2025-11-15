import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdapterService } from '../adapter/adapter.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private adapterService: AdapterService) {}

  @Get()
  @ApiOperation({ summary: 'Service health check' })
  async healthCheck() {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString()
    };
  }

  @Get('providers')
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
