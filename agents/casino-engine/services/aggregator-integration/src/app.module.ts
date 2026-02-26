import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { APP_GUARD } from '@nestjs/core';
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
import { GamesModule } from './games/games.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { AuthServiceClient } from './clients/auth-service.client';
import { CircuitBreakerService } from './common/resilience/circuit-breaker.service';
import { AddTenantIdToGscPlayerMappings1738368000000 } from './migrations/1738368000000-AddTenantIdToGscPlayerMappings';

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
        migrations: [AddTenantIdToGscPlayerMappings1738368000000],
        migrationsRun: true,
        synchronize: false,
        logging: configService.get('NODE_ENV') !== 'production',
        ssl: configService.get('DATABASE_SSL') === 'true' || configService.get('DB_SSL') === 'true'
          ? { rejectUnauthorized: false }
          : false,
      })
    }),
    // JWT Module for token validation
    JwtModule.registerAsync({
      global: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET') || 'default-secret',
        signOptions: {
          expiresIn: '15m',
        },
      }),
    }),
    PassportModule.register({ defaultStrategy: 'jwt' }),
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
    CatalogModule,
    GamesModule
  ],
  providers: [
    AuthServiceClient,
    CircuitBreakerService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
