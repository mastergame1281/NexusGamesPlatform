import { Module } from '@nestjs/common';
import { SecurityAuditService } from './security-audit.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { SECURITY_AUDIT_SERVICE } from '../../../../../libs/security-audit/src';

@Module({
  imports: [PrismaModule],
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
