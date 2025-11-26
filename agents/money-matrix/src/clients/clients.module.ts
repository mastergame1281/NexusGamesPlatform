import { Module, Global } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GammatrixCoreClient } from './gammatrix-core.client';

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
  ],
  providers: [GammatrixCoreClient],
  exports: [GammatrixCoreClient],
})
export class ClientsModule {}
