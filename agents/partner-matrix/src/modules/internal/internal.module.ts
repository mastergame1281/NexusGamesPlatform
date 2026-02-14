import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { InternalController } from './internal.controller';
import { InternalService } from './internal.service';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { PrismaModule } from '../../prisma/prisma.module';
import { CommissionModule } from '../commission/commission.module';

@Module({
  imports: [ConfigModule, PrismaModule, CommissionModule],
  controllers: [InternalController],
  providers: [InternalService, InternalApiKeyGuard],
  exports: [InternalService],
})
export class InternalModule {}
