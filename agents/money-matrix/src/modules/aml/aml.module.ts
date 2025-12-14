import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AMLAlert } from './entities/aml-alert.entity';
import { PlayerRiskProfile } from './entities/player-risk-profile.entity';
import { SARReport } from './entities/sar-report.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { AMLMonitoringService } from './services/aml-monitoring.service';
import { AMLController } from './controllers/aml.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AMLAlert,
      PlayerRiskProfile,
      SARReport,
      Transaction,
    ]),
  ],
  controllers: [AMLController],
  providers: [AMLMonitoringService],
  exports: [AMLMonitoringService],
})
export class AMLModule {}
