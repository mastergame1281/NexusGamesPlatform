import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Event } from './entities/event.entity';
import { League } from './entities/league.entity';
import { EventsService } from './events.service';
import { LeaguesService } from './leagues.service';
import { EventsController } from './events.controller';
import { LeaguesController } from './leagues.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Event, League])],
  controllers: [EventsController, LeaguesController],
  providers: [EventsService, LeaguesService],
  exports: [EventsService, LeaguesService],
})
export class EventsModule {}
