import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ProvisioningService } from './provisioning.service';
import { ProvisioningController } from './provisioning.controller';
import { TenantModule } from '../tenant/tenant.module';
import { KafkaModule } from '../../shared/kafka/kafka.module';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'provisioning',
    }),
    TenantModule,
    KafkaModule,
  ],
  controllers: [ProvisioningController],
  providers: [ProvisioningService],
  exports: [ProvisioningService],
})
export class ProvisioningModule {}
