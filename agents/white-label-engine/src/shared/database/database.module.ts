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
        return {
          type: 'postgres',
          host: configService.get<string>('DB_HOST', 'localhost'),
          port: configService.get<number>('DB_PORT', 5432),
          username: configService.get<string>('DB_USERNAME', 'pgadmin'),
          password: configService.get<string>('DB_PASSWORD'),
          database: configService.get<string>('DB_NAME', 'whitelabelengine'),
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
          ssl: configService.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
        };
      },
      inject: [ConfigService],
    }),
  ],
})
export class DatabaseModule {}
