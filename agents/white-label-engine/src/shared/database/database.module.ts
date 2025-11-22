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

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DB_HOST', 'localhost'),
        port: configService.get('DB_PORT', 5432),
        username: configService.get('DB_USER', 'postgres'),
        password: configService.get('DB_PASSWORD', 'postgres'),
        database: configService.get('DB_NAME', 'white_label_engine'),
        entities: [Tenant, TenantDomain, TenantTheme, TenantConfig, TenantAsset, TenantApiKey, ApiUsage],
        synchronize: configService.get('DB_SYNC') === 'true',
        logging: configService.get('NODE_ENV') === 'development',
        ssl: configService.get('DB_SSL') === 'true' ? { rejectUnauthorized: false } : false,
      }),
      inject: [ConfigService],
    }),
  ],
})
export class DatabaseModule {}
