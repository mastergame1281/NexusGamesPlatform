import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { AggregatorModule } from '../aggregator/aggregator.module';

@Module({
  imports: [AggregatorModule],
  controllers: [HealthController]
})
export class HealthModule {}
