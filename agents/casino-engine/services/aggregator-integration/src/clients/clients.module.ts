import { Module, Global } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { MoneyMatrixClient } from './money-matrix.client';
import { BonusEngineClient } from './bonus-engine.client';

@Global()
@Module({
  imports: [
    HttpModule.register({
      timeout: 10000,
      maxRedirects: 5
    }),
    ConfigModule
  ],
  providers: [MoneyMatrixClient, BonusEngineClient],
  exports: [MoneyMatrixClient, BonusEngineClient]
})
export class ClientsModule {}
