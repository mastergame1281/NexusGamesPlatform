import { Module, Global } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { MoneyMatrixClient } from './money-matrix.client';

@Global()
@Module({
  imports: [
    HttpModule.register({
      timeout: 10000,
      maxRedirects: 5
    }),
    ConfigModule
  ],
  providers: [MoneyMatrixClient],
  exports: [MoneyMatrixClient]
})
export class ClientsModule {}
