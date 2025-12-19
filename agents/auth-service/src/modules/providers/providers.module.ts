import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ProvidersService } from './providers.service';
import { ProvidersController } from './providers.controller';
import { ProviderRegistry } from './provider-registry';

@Module({
  imports: [ConfigModule],
  controllers: [ProvidersController],
  providers: [ProvidersService, ProviderRegistry],
  exports: [ProvidersService, ProviderRegistry],
})
export class ProvidersModule {}
