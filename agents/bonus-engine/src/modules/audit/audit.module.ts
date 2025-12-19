import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BonusAuditService } from './audit.service';
import { BonusAuditLog } from './entities/audit-log.entity';

@Module({
  imports: [TypeOrmModule.forFeature([BonusAuditLog])],
  providers: [BonusAuditService],
  exports: [BonusAuditService],
})
export class AuditModule {}
