import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogBuilderService } from './catalog-builder.service';
import { CatalogController } from './catalog.controller';
import { AggregatorGameMapping } from '../entities/aggregator-game-mapping.entity';
import { Game } from '../entities/game.entity';
import { Provider } from '../entities/provider.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AggregatorGameMapping, Game, Provider])
  ],
  controllers: [CatalogController],
  providers: [CatalogBuilderService],
  exports: [CatalogBuilderService]
})
export class CatalogModule {}
