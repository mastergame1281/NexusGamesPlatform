import { Module } from '@nestjs/common';
import { AdapterModule } from '../adapter/adapter.module';
import { HealthController } from './health.controller';

@Module({
  imports: [AdapterModule],
  controllers: [HealthController]
})
export class HealthModule {}
