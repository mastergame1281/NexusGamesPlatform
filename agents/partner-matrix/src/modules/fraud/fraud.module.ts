import { Module } from '@nestjs/common';
import { FraudService } from './fraud.service';
import { FraudDetectionService } from './fraud-detection.service';
import { FraudController } from './fraud.controller';

@Module({
  controllers: [FraudController],
  providers: [FraudService, FraudDetectionService],
  exports: [FraudService, FraudDetectionService],
})
export class FraudModule {}
