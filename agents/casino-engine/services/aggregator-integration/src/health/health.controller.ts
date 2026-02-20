import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { AggregatorService } from '../aggregator/aggregator.service';
import { KafkaService } from '../kafka/kafka.service';
import { Public } from '../common/decorators/public.decorator';

@Controller()
@Public()
export class HealthController {
  constructor(
    private aggregatorService: AggregatorService,
    private kafkaService: KafkaService,
  ) {}

  @Get('health')
  async check() {
    const kafkaHealthy = this.kafkaService.isHealthy();
    const timestamp = new Date().toISOString();

    if (!kafkaHealthy) {
      throw new ServiceUnavailableException({
        status: 'degraded',
        kafka: false,
        timestamp,
        service: 'aggregator-integration',
      });
    }

    return {
      status: 'ok',
      kafka: true,
      timestamp,
      service: 'aggregator-integration',
    };
  }

  @Get('api/v1/health')
  async apiCheck() {
    const kafkaHealthy = this.kafkaService.isHealthy();
    const timestamp = new Date().toISOString();

    if (!kafkaHealthy) {
      throw new ServiceUnavailableException({
        status: 'degraded',
        kafka: false,
        timestamp,
        service: 'aggregator-integration',
      });
    }

    return {
      status: 'ok',
      kafka: true,
      timestamp,
      service: 'aggregator-integration',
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
