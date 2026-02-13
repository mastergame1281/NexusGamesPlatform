import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Odds } from './entities/odds.entity';
import { OddsHistory } from './entities/odds-history.entity';
import { OddsService } from './odds.service';
import { OddsController } from './odds.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Odds, OddsHistory])],
  controllers: [OddsController],
  providers: [OddsService],
  exports: [OddsService],
})
export class OddsModule {}
