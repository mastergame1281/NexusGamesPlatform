import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { SessionModule } from './session/session.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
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
        synchronize: false,
        retryAttempts: 10,
        retryDelay: 3000,
        autoLoadEntities: true,
        ssl: sslConfig,
        extra: sslConfig ? { ssl: sslConfig } : {},
      };
    })()),
    HttpModule,
    SessionModule
  ],
  controllers: [HealthController]
})
export class AppModule {}
