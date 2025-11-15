import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ThrottlerModule } from '@nestjs/throttler';
import { ProxyController } from './proxy.controller';

@Module({
  imports: [
    HttpModule,
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 100
    }])
  ],
  controllers: [ProxyController]
})
export class AppModule {}
