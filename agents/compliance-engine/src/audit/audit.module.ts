import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditService } from './audit.service';
import { ComplianceAuditLog } from './entities/audit-log.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([ComplianceAuditLog])],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
