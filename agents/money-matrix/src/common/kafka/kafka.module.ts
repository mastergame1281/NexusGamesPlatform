import { Module, Global, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { KafkaProducerService } from './kafka-producer.service';
import { KafkaConsumerService } from './kafka-consumer.service';
import { PlayerLimitsModule } from '@modules/player-limits/player-limits.module';
import { WithdrawalApprovalModule } from '@modules/withdrawal-approval/withdrawal-approval.module';

@Global()
@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: 'KAFKA_SERVICE',
        imports: [ConfigModule],
        inject: [ConfigService],
        useFactory: (configService: ConfigService) => ({
          transport: Transport.KAFKA,
          options: {
            client: {
              clientId: configService.get<string>('KAFKA_CLIENT_ID', 'money-matrix'),
              brokers: configService.get<string>('KAFKA_BROKERS', 'localhost:9092').split(','),
              connectionTimeout: 10000,
              retry: {
                initialRetryTime: 100,
                retries: 5,
              },
            },
            producer: {
              allowAutoTopicCreation: false,
              idempotent: true,
            },
          },
        }),
      },
    ]),
    ConfigModule,
    forwardRef(() => PlayerLimitsModule),
    forwardRef(() => WithdrawalApprovalModule),
  ],
  providers: [KafkaProducerService, KafkaConsumerService],
  exports: [KafkaProducerService, KafkaConsumerService],
})
export class KafkaModule {}
