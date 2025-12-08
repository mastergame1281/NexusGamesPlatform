import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { TenantApiKey } from './entities/tenant-api-key.entity';
import { ApiUsage } from './entities/api-usage.entity';
import { ApiKeyService } from './api-key.service';
import { ApiKeyController } from './api-key.controller';
import { ApiKeyGuard } from './guards/api-key.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([TenantApiKey, ApiUsage]),
    CacheModule.register({
      ttl: 300, // 5 minutes default TTL
      max: 1000, // Max cached items
    }),
  ],
  controllers: [ApiKeyController],
  providers: [ApiKeyService, ApiKeyGuard],
  exports: [ApiKeyService, ApiKeyGuard],
})
export class ApiModule {}
