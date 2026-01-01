import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { ProviderModule } from './provider/provider.module';
import { AdapterModule } from './adapter/adapter.module';
import { WalletModule } from './wallet/wallet.module';
import { HealthModule } from './health/health.module';
import { ReconciliationModule } from './reconciliation/reconciliation.module';
import { RngModule } from './rng/rng.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      entities: [__dirname + '/**/*.entity{.ts,.js}'],
      // SAFETY: Never allow synchronize in production
      synchronize: process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'prod' && process.env.DB_SYNC === 'true',
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    }),
    HttpModule,
    ProviderModule,
    AdapterModule,
    WalletModule,
    HealthModule,
    ReconciliationModule,
    RngModule
  ]
})
export class AppModule {}
