import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';

// Controllers
import { RgController } from './rg.controller';

// Services
import { RgService } from './rg.service';
import { LimitsService } from './limits/limits.service';
import { GamstopService } from './gamstop/gamstop.service';

// Entities
import { PlayerLimit } from './entities/player-limit.entity';
import { SelfExclusion } from './entities/self-exclusion.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([PlayerLimit, SelfExclusion]),
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 5,
    }),
  ],
  controllers: [RgController],
  providers: [RgService, LimitsService, GamstopService],
  exports: [RgService, LimitsService, GamstopService],
})
export class RgModule {}
