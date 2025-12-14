import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { PCIAccessLog } from './entities/pci-access-log.entity';
import { CardMaskingService } from './services/card-masking.service';
import { PCIAuditService } from './services/pci-audit.service';
import { PCIAccessGuard } from './guards/pci-access.guard';
import { CardDataInterceptor } from './interceptors/card-data.interceptor';

/**
 * PCI DSS Compliance Module
 *
 * Implements PCI DSS Requirements:
 * - Requirement 3: Protect stored cardholder data
 * - Requirement 4: Encrypt transmission of cardholder data
 * - Requirement 7: Restrict access by business need to know
 * - Requirement 10: Track and monitor all access to cardholder data
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([PCIAccessLog]),
    ScheduleModule.forRoot(),
  ],
  providers: [
    CardMaskingService,
    PCIAuditService,
    PCIAccessGuard,
    CardDataInterceptor,
  ],
  exports: [
    CardMaskingService,
    PCIAuditService,
    PCIAccessGuard,
    CardDataInterceptor,
  ],
})
export class PCIComplianceModule {}
