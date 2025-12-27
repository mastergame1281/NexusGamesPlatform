import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SECURITY_AUDIT_SERVICE } from '../../../../../libs/security-audit/src';
import { SecurityAuditLog } from './entities/security-audit-log.entity';
import { SecurityAuditService } from './security-audit.service';

@Module({
  imports: [TypeOrmModule.forFeature([SecurityAuditLog])],
  providers: [
    SecurityAuditService,
    {
      provide: SECURITY_AUDIT_SERVICE,
      useExisting: SecurityAuditService,
    },
  ],
  exports: [SecurityAuditService, SECURITY_AUDIT_SERVICE],
})
export class SecurityAuditModule {}
