import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { KafkaService } from '../../shared/kafka/kafka.service';

@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(private readonly kafkaService: KafkaService) {}

  @Get('health')
  @Public()
  @ApiOperation({ summary: 'Health check (K8s probes)' })
  check() {
    return {
      status: 'ok',
      service: 'odds-matrix',
      kafka: this.kafkaService.isHealthy(),
      timestamp: new Date().toISOString(),
    };
  }

  @Get('api/v1/health')
  @Public()
  @ApiOperation({ summary: 'API health check' })
  apiCheck() {
    return {
      status: 'ok',
      service: 'odds-matrix',
      version: '1.0.0',
      kafka: this.kafkaService.isHealthy(),
      timestamp: new Date().toISOString(),
    };
  }
}
