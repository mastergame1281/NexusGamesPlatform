import { Module, Global } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GammatrixCoreClient } from './gammatrix-core.client';
import { AuthServiceClient } from './auth-service.client';
import { BonusEngineClient } from './bonus-engine.client';
import { ResilienceModule } from '@common/resilience/resilience.module';

@Global()
@Module({
  imports: [
    HttpModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        timeout: configService.get('HTTP_TIMEOUT', 10000),
        maxRedirects: 5,
        headers: {
          'Content-Type': 'application/json',
          'X-Service-Name': 'money-matrix',
        },
      }),
    }),
    ConfigModule,
    ResilienceModule,
  ],
  providers: [GammatrixCoreClient, AuthServiceClient, BonusEngineClient],
  exports: [GammatrixCoreClient, AuthServiceClient, BonusEngineClient],
})
export class ClientsModule {}
