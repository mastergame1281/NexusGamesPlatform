import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Tenant } from '../../modules/tenant/entities/tenant.entity';
import { TenantDomain } from '../../modules/tenant/entities/tenant-domain.entity';
import { TenantTheme } from '../../modules/tenant/entities/tenant-theme.entity';
import { TenantConfig } from '../../modules/tenant/entities/tenant-config.entity';
import { TenantAsset } from '../../modules/tenant/entities/tenant-asset.entity';
import { TenantApiKey } from '../../modules/api/entities/tenant-api-key.entity';
import { ApiUsage } from '../../modules/api/entities/api-usage.entity';
import { Subscription } from '../../modules/billing/entities/subscription.entity';
import { Invoice } from '../../modules/billing/entities/invoice.entity';
import { UsageRecord } from '../../modules/billing/entities/usage-record.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const nodeEnv = configService.get('NODE_ENV');
        const isProduction = nodeEnv === 'production' || nodeEnv === 'prod';

        const dbHost = configService.get<string>('DB_HOST', 'localhost');
        const dbPort = configService.get<number>('DB_PORT', 5432);
        const dbUsername = configService.get<string>('DB_USERNAME', 'pgadmin');
        const dbPassword = configService.get<string>('DB_PASSWORD');
        const dbDatabase = configService.get<string>('DB_NAME', 'whitelabelengine');
        const sslConfig = configService.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false;
        const readHost = configService.get<string>('DB_READ_HOST') || dbHost;
        const readPort = configService.get<number>('DB_READ_PORT') || dbPort;

        return {
          type: 'postgres',
          replication: {
            master: {
              host: dbHost,
              port: dbPort,
              username: dbUsername,
              password: dbPassword,
              database: dbDatabase,
            },
            slaves: [{
              host: readHost,
              port: readPort,
              username: dbUsername,
              password: dbPassword,
              database: dbDatabase,
            }],
          },
          entities: [
            Tenant,
            TenantDomain,
            TenantTheme,
            TenantConfig,
            TenantAsset,
            TenantApiKey,
            ApiUsage,
            Subscription,
            Invoice,
            UsageRecord,
          ],
          // SAFETY: Never allow synchronize in production
          synchronize: !isProduction && configService.get('DB_SYNC') === 'true',
          logging: configService.get('NODE_ENV') === 'development',
          ssl: sslConfig,
          extra: sslConfig ? { ssl: sslConfig } : {},
        };
      },
      inject: [ConfigService],
    }),
  ],
})
export class DatabaseModule {}
