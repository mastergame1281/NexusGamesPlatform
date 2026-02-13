import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LobbySection } from './lobby-section.entity';
import { LobbySectionService } from './lobby-section.service';
import { LobbySectionController } from './lobby-section.controller';

@Module({
  imports: [TypeOrmModule.forFeature([LobbySection])],
  controllers: [LobbySectionController],
  providers: [LobbySectionService],
  exports: [LobbySectionService],
})
export class LobbyModule {}
