import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { CampaignModule } from './campaign/campaign.module';
import { AllocationModule } from './allocation/allocation.module';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController],
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot((() => {
      const masterUrl = process.env.DATABASE_URL || 'postgresql://localhost:5432/casino_engine';
      const readUrl = process.env.DATABASE_READ_URL || masterUrl;
      const sslConfig = process.env.DATABASE_SSL === 'true' || process.env.DB_SSL === 'true'
        ? { rejectUnauthorized: false }
        : false;

      return {
        type: 'postgres',
        replication: {
          master: { url: masterUrl },
          slaves: [{ url: readUrl }],
        },
        entities: [__dirname + '/**/*.entity{.ts,.js,.jsc}'],
        synchronize: process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'prod' && process.env.DB_SYNC === 'true',
        logging: process.env.NODE_ENV === 'development',
        retryAttempts: 10,
        retryDelay: 3000,
        autoLoadEntities: true,
        ssl: sslConfig,
        extra: sslConfig ? { ssl: sslConfig } : {},
      };
    })()),
    ScheduleModule.forRoot(),
    CampaignModule,
    AllocationModule,
  ],
})
export class AppModule {}
