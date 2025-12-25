import { Controller, Get } from '@nestjs/common';
import { AggregatorService } from '../aggregator/aggregator.service';
import { Public } from '../common/decorators/public.decorator';

@Controller()
@Public()
export class HealthController {
  constructor(private aggregatorService: AggregatorService) {}

  @Get('health')
  async check() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'aggregator-integration'
    };
  }

  @Get('api/v1/health')
  async apiCheck() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'aggregator-integration'
    };
  }

  @Get('health/aggregators')
  async checkAggregators() {
    const health = await this.aggregatorService.healthCheckAll();
    const circuits = this.aggregatorService.getCircuitStates();

    return {
      timestamp: new Date().toISOString(),
      aggregators: Object.keys(health).map(type => ({
        type,
        healthy: health[type as keyof typeof health],
        circuitState: circuits[type as keyof typeof circuits]
      }))
    };
  }
}
