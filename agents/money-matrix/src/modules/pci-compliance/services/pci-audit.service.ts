import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PCIAccessLog } from '../entities/pci-access-log.entity';
import { LogPCIAccessDto, PCIDataType, PCIAccessAction } from '../dto/pci.dto';

/**
 * PCI DSS Requirement 10: Track and monitor all access to network resources and cardholder data
 * - Log all access to cardholder data
 * - Logs must be tamper-evident and retained for at least 1 year
 * - Implement automated audit trails
 */
@Injectable()
export class PCIAuditService {
  private readonly logger = new Logger(PCIAuditService.name);

  constructor(
    @InjectRepository(PCIAccessLog)
    private readonly accessLogRepository: Repository<PCIAccessLog>,
  ) {}

  /**
   * PCI DSS Requirement 10.2: Log all access to cardholder data
   */
  async logAccess(dto: LogPCIAccessDto): Promise<PCIAccessLog> {
    try {
      const log = this.accessLogRepository.create({
        tenantId: dto.tenantId,
        userId: dto.userId,
        userEmail: dto.userEmail,
        dataType: dto.dataType,
        action: dto.action,
        resourceId: dto.resourceId,
        maskedValue: dto.maskedValue,
        ipAddress: dto.ipAddress,
        userAgent: dto.userAgent,
        requestId: dto.requestId,
        metadata: dto.metadata,
        accessGranted: dto.accessGranted ?? true,
        denialReason: dto.denialReason,
      });

      const savedLog = await this.accessLogRepository.save(log);

      // PCI DSS: Separate security log for high-risk operations
      if (dto.action === PCIAccessAction.DETOKENIZE) {
        this.logger.warn(
          `[PCI AUDIT] DETOKENIZE - User: ${dto.userId}, IP: ${dto.ipAddress}, Resource: ${dto.resourceId}`,
        );
      }

      return savedLog;
    } catch (error) {
      // PCI DSS: Logging failures must be alerted
      this.logger.error(
        `Failed to log PCI access: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Log PAN access (view or mask operation)
   */
  async logPANAccess(
    tenantId: string,
    userId: string,
    maskedPan: string,
    action: PCIAccessAction,
    ipAddress: string,
    metadata?: Record<string, any>,
  ): Promise<void> {
    await this.logAccess({
      tenantId,
      userId,
      dataType: PCIDataType.PAN,
      action,
      maskedValue: maskedPan,
      ipAddress,
      metadata,
    });
  }

  /**
   * Log tokenization operation
   */
  async logTokenization(
    tenantId: string,
    userId: string,
    maskedPan: string,
    token: string,
    ipAddress: string,
    resourceId?: string,
  ): Promise<void> {
    await this.logAccess({
      tenantId,
      userId,
      dataType: PCIDataType.CARD_TOKEN,
      action: PCIAccessAction.TOKENIZE,
      maskedValue: maskedPan,
      resourceId,
      ipAddress,
      metadata: {
        tokenPrefix: token.substring(0, 12),
      },
    });
  }

  /**
   * Log detokenization operation (HIGH RISK - requires justification)
   */
  async logDetokenization(
    tenantId: string,
    userId: string,
    userEmail: string,
    maskedPan: string,
    reason: string,
    ipAddress: string,
    resourceId?: string,
    accessGranted: boolean = true,
    denialReason?: string,
  ): Promise<void> {
    await this.logAccess({
      tenantId,
      userId,
      userEmail,
      dataType: PCIDataType.PAN,
      action: PCIAccessAction.DETOKENIZE,
      maskedValue: maskedPan,
      resourceId,
      ipAddress,
      metadata: {
        reason,
        severity: 'HIGH',
      },
      accessGranted,
      denialReason,
    });

    // Additional alert for detokenization
    if (accessGranted) {
      this.logger.warn(
        `[PCI SECURITY] Card detokenized - User: ${userEmail} (${userId}), Card: ${maskedPan}, Reason: ${reason}`,
      );
    } else {
      this.logger.error(
        `[PCI SECURITY] Detokenization denied - User: ${userEmail} (${userId}), Reason: ${denialReason}`,
      );
    }
  }

  /**
   * PCI DSS Requirement 10.3: Record audit trail entries for all system components
   */
  async getAccessLogs(
    tenantId: string,
    filters: {
      userId?: string;
      dataType?: PCIDataType;
      action?: PCIAccessAction;
      startDate?: Date;
      endDate?: Date;
      accessGranted?: boolean;
    },
    limit: number = 100,
  ): Promise<PCIAccessLog[]> {
    const query = this.accessLogRepository
      .createQueryBuilder('log')
      .where('log.tenantId = :tenantId', { tenantId })
      .orderBy('log.accessedAt', 'DESC')
      .limit(limit);

    if (filters.userId) {
      query.andWhere('log.userId = :userId', { userId: filters.userId });
    }

    if (filters.dataType) {
      query.andWhere('log.dataType = :dataType', {
        dataType: filters.dataType,
      });
    }

    if (filters.action) {
      query.andWhere('log.action = :action', { action: filters.action });
    }

    if (filters.startDate) {
      query.andWhere('log.accessedAt >= :startDate', {
        startDate: filters.startDate,
      });
    }

    if (filters.endDate) {
      query.andWhere('log.accessedAt <= :endDate', {
        endDate: filters.endDate,
      });
    }

    if (filters.accessGranted !== undefined) {
      query.andWhere('log.accessGranted = :accessGranted', {
        accessGranted: filters.accessGranted,
      });
    }

    return query.getMany();
  }

  /**
   * Get suspicious access patterns
   * PCI DSS: Detect and report anomalies
   */
  async getSuspiciousActivity(
    tenantId: string,
    timeWindowHours: number = 24,
  ): Promise<SuspiciousActivity[]> {
    const startDate = new Date(Date.now() - timeWindowHours * 60 * 60 * 1000);

    // Find users with excessive detokenization attempts
    const excessiveDetokenization = await this.accessLogRepository
      .createQueryBuilder('log')
      .select('log.userId', 'userId')
      .addSelect('log.userEmail', 'userEmail')
      .addSelect('COUNT(*)', 'count')
      .where('log.tenantId = :tenantId', { tenantId })
      .andWhere('log.action = :action', {
        action: PCIAccessAction.DETOKENIZE,
      })
      .andWhere('log.accessedAt >= :startDate', { startDate })
      .groupBy('log.userId')
      .addGroupBy('log.userEmail')
      .having('COUNT(*) > :threshold', { threshold: 10 })
      .getRawMany();

    // Find denied access attempts
    const deniedAccess = await this.accessLogRepository
      .createQueryBuilder('log')
      .select('log.userId', 'userId')
      .addSelect('log.userEmail', 'userEmail')
      .addSelect('COUNT(*)', 'count')
      .where('log.tenantId = :tenantId', { tenantId })
      .andWhere('log.accessGranted = :granted', { granted: false })
      .andWhere('log.accessedAt >= :startDate', { startDate })
      .groupBy('log.userId')
      .addGroupBy('log.userEmail')
      .having('COUNT(*) > :threshold', { threshold: 5 })
      .getRawMany();

    const suspicious: SuspiciousActivity[] = [];

    excessiveDetokenization.forEach((item) => {
      suspicious.push({
        userId: item.userId,
        userEmail: item.userEmail,
        reason: 'Excessive detokenization attempts',
        count: parseInt(item.count),
        severity: 'HIGH',
      });
    });

    deniedAccess.forEach((item) => {
      suspicious.push({
        userId: item.userId,
        userEmail: item.userEmail,
        reason: 'Multiple denied access attempts',
        count: parseInt(item.count),
        severity: 'CRITICAL',
      });
    });

    if (suspicious.length > 0) {
      this.logger.error(
        `[PCI ALERT] Suspicious activity detected: ${suspicious.length} anomalies`,
      );
    }

    return suspicious;
  }

  /**
   * Generate compliance report
   * PCI DSS: Regular review of logs
   */
  async generateComplianceReport(
    tenantId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<PCIComplianceReport> {
    const logs = await this.getAccessLogs(
      tenantId,
      { startDate, endDate },
      10000,
    );

    const report: PCIComplianceReport = {
      tenantId,
      reportPeriod: { startDate, endDate },
      totalAccesses: logs.length,
      accessesByType: {},
      accessesByAction: {},
      deniedAccesses: logs.filter((l) => !l.accessGranted).length,
      uniqueUsers: new Set(logs.map((l) => l.userId)).size,
      detokenizationCount: logs.filter(
        (l) => l.action === PCIAccessAction.DETOKENIZE,
      ).length,
      suspiciousActivity: await this.getSuspiciousActivity(tenantId),
      generatedAt: new Date(),
    };

    // Count by data type
    logs.forEach((log) => {
      report.accessesByType[log.dataType] =
        (report.accessesByType[log.dataType] || 0) + 1;
      report.accessesByAction[log.action] =
        (report.accessesByAction[log.action] || 0) + 1;
    });

    return report;
  }

  /**
   * PCI DSS: Retain audit logs for at least 1 year
   */
  async archiveOldLogs(retentionDays: number = 365): Promise<number> {
    const archiveDate = new Date(
      Date.now() - retentionDays * 24 * 60 * 60 * 1000,
    );

    // In production, archive to cold storage instead of deleting
    const result = await this.accessLogRepository
      .createQueryBuilder()
      .delete()
      .where('accessedAt < :archiveDate', { archiveDate })
      .execute();

    const affectedCount = result.affected ?? 0;

    if (affectedCount > 0) {
      this.logger.log(`Archived ${affectedCount} old PCI access logs`);
    }

    return affectedCount;
  }
}

export interface SuspiciousActivity {
  userId: string;
  userEmail: string;
  reason: string;
  count: number;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export interface PCIComplianceReport {
  tenantId: string;
  reportPeriod: {
    startDate: Date;
    endDate: Date;
  };
  totalAccesses: number;
  accessesByType: Record<string, number>;
  accessesByAction: Record<string, number>;
  deniedAccesses: number;
  uniqueUsers: number;
  detokenizationCount: number;
  suspiciousActivity: SuspiciousActivity[];
  generatedAt: Date;
}
