import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { InternalController } from './internal.controller';
import { InternalService } from './internal.service';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { Player } from '../player/entities/player.entity';
import { WalletModule } from '../wallet/wallet.module';
import { KafkaModule } from '../../shared/kafka/kafka.module';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Player]),
    WalletModule,
    KafkaModule,
    HttpModule,
  ],
  controllers: [InternalController],
  providers: [InternalService, InternalApiKeyGuard],
  exports: [InternalService],
})
export class InternalModule {}
