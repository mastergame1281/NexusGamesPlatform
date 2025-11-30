import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ClientsModule } from './clients/clients.module';
import { AggregatorModule } from './aggregator/aggregator.module';
import { CallbackModule } from './callback/callback.module';
import { SyncModule } from './sync/sync.module';
import { LaunchModule } from './launch/launch.module';
import { ReconciliationModule } from './reconciliation/reconciliation.module';
import { HealthModule } from './health/health.module';
import { CatalogModule } from './catalog/catalog.module';
import { SessionModule } from './session/session.module';
import { KafkaModule } from './kafka/kafka.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env']
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        url: configService.get('DATABASE_URL'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        synchronize: false,
        logging: configService.get('NODE_ENV') !== 'production'
      })
    }),
    HttpModule,
    KafkaModule,
    SessionModule,
    ClientsModule,
    AggregatorModule,
    CallbackModule,
    SyncModule,
    LaunchModule,
    ReconciliationModule,
    HealthModule,
    CatalogModule
  ]
})
export class AppModule {}
