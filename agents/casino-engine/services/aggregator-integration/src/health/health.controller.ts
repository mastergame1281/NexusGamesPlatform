import { Controller, Get } from '@nestjs/common';
import { AggregatorService } from '../aggregator/aggregator.service';
import { Public } from '../common/decorators/public.decorator';

@Controller('health')
@Public()
export class HealthController {
  constructor(private aggregatorService: AggregatorService) {}

  @Get()
  async check() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'aggregator-integration'
    };
  }

  @Get('aggregators')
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
