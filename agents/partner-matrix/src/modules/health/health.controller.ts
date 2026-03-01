import { Controller, Get, Res } from '@nestjs/common';
import { Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { KafkaConsumerService } from '../../shared/kafka/kafka-consumer.service';

@Controller()
@Public()
export class HealthController {
  constructor(private kafkaConsumer: KafkaConsumerService) {}

  @Get('health')
  check(@Res() res: Response) {
    const kafka = this.kafkaConsumer.getHealthStatus();
    const isHealthy = !kafka.enabled || kafka.connected;
    const status = isHealthy ? 'ok' : 'degraded';

    res.status(isHealthy ? 200 : 503).json({
      status,
      service: 'partner-matrix',
      kafka,
      timestamp: new Date().toISOString(),
    });
  }

  @Get('api/v1/health')
  apiCheck(@Res() res: Response) {
    const kafka = this.kafkaConsumer.getHealthStatus();
    const isHealthy = !kafka.enabled || kafka.connected;
    const status = isHealthy ? 'ok' : 'degraded';

    res.status(isHealthy ? 200 : 503).json({
      status,
      service: 'partner-matrix',
      kafka,
      timestamp: new Date().toISOString(),
    });
  }
}
