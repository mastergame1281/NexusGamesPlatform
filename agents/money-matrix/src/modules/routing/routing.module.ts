import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RoutingRule } from './entities/routing-rule.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';
import { RoutingService } from './services/routing.service';

@Module({
  imports: [TypeOrmModule.forFeature([RoutingRule, PaymentProvider])],
  providers: [RoutingService],
  exports: [RoutingService],
})
export class RoutingModule {}
