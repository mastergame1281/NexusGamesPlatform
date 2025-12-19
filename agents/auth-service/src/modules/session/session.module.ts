import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SessionService } from './session.service';
import { RedisService } from './redis.service';

@Module({
  imports: [ConfigModule],
  providers: [SessionService, RedisService],
  exports: [SessionService],
})
export class SessionModule {}
