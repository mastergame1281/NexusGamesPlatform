import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AmlAlert,
  AlertType,
  AlertSeverity,
  AlertStatus,
} from './entities/aml-alert.entity';
import { AmlRuleEngine, TransactionContext, RuleResult } from './rules/rule-engine';
import { PEPScreeningService, PlayerScreeningData } from './screening/pep-screening.service';
import { SanctionsScreeningService } from './screening/sanctions-screening.service';
import { SourceOfFundsService } from './sof/source-of-funds.service';
import { AuditService } from '../audit/audit.service';
import { ComplianceAuditAction } from '../audit/entities/audit-log.entity';
import { AlertFiltersDto } from './dto/aml.dto';

/**
 * AML Service
 * Coordinates AML rule evaluation, screening, and alert management
 */
@Injectable()
export class AmlService {
  private readonly logger = new Logger(AmlService.name);

  constructor(
    @InjectRepository(AmlAlert)
    private readonly alertRepo: Repository<AmlAlert>,
    private readonly ruleEngine: AmlRuleEngine,
    private readonly pepScreening: PEPScreeningService,
    private readonly sanctionsScreening: SanctionsScreeningService,
    private readonly sofService: SourceOfFundsService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Evaluate a transaction against AML rules
   */
  async evaluateTransaction(
    tenantId: string,
    context: TransactionContext,
  ): Promise<{
    riskScore: number;
    alertCreated: boolean;
    alert?: AmlAlert;
    ruleResults: RuleResult[];
    recommendations: string[];
  }> {
    this.logger.log(
      `Evaluating transaction ${context.transaction.id} for player ${context.playerId}`,
    );

    // Run rule evaluation
    const ruleResults = await this.ruleEngine.evaluate(context);
    const riskScore = this.ruleEngine.calculateRiskScore(ruleResults);
    const shouldAlert = this.ruleEngine.shouldCreateAlert(ruleResults);

    let alert: AmlAlert | undefined;
    const recommendations: string[] = [];

    // Create alert if needed
    if (shouldAlert) {
      const triggeredRules = ruleResults.filter((r) => r.triggered);
      const severity = this.ruleEngine.getHighestSeverity(ruleResults);
      const alertType = this.determineAlertType(triggeredRules);

      alert = await this.createAlert(
        tenantId,
        context.playerId,
        {
          alertType,
          severity,
          riskScore,
          triggeredRules: triggeredRules.map((r) => ({
            ruleId: r.ruleId,
            ruleName: r.ruleName,
            severity: r.severity,
            score: r.score,
            reason: r.reason,
            details: r.details,
          })),
          transactionDetails: {
            transactionId: context.transaction.id,
            type: context.transaction.type,
            amount: context.transaction.amount,
            currency: context.transaction.currency,
            method: context.transaction.method,
            timestamp: context.transaction.timestamp,
          },
          playerSnapshot: {
            kycStatus: context.player.kycStatus,
            accountAge: context.player.accountAge,
            totalDeposits: context.player.totalDeposits,
            totalWithdrawals: context.player.totalWithdrawals,
            previousRiskScore: context.player.riskScore,
          },
          jurisdiction: context.jurisdiction,
        },
      );

      recommendations.push('Manual review required due to triggered AML rules');
    }

    // Generate recommendations based on results
    const sofTrigger = ruleResults.find(
      (r) => r.ruleId === 'THR003' && r.triggered,
    );
    if (sofTrigger) {
      recommendations.push('Source of Funds verification recommended');
    }

    const pepTrigger = ruleResults.find(
      (r) => r.ruleId === 'PAT007' && r.triggered,
    );
    if (pepTrigger) {
      recommendations.push('Enhanced Due Diligence for PEP required');
    }

    const unverifiedTrigger = ruleResults.find(
      (r) => r.ruleId === 'THR006' && r.triggered,
    );
    if (unverifiedTrigger) {
      recommendations.push('KYC verification urgently required');
    }

    return {
      riskScore,
      alertCreated: shouldAlert,
      alert,
      ruleResults,
      recommendations,
    };
  }

  /**
   * Create an AML alert
   */
  async createAlert(
    tenantId: string,
    playerId: string,
    data: {
      alertType: AlertType;
      severity: AlertSeverity;
      riskScore: number;
      triggeredRules: any[];
      transactionDetails?: any;
      playerSnapshot?: any;
      jurisdiction?: string;
      description?: string;
    },
  ): Promise<AmlAlert> {
    const alert = this.alertRepo.create({
      tenantId,
      playerId,
      alertType: data.alertType,
      severity: data.severity,
      status: AlertStatus.OPEN,
      riskScore: data.riskScore,
      triggeredRules: data.triggeredRules,
      transactionDetails: data.transactionDetails,
      playerSnapshot: data.playerSnapshot,
      jurisdiction: data.jurisdiction,
      description: data.description || `AML alert: ${data.alertType}`,
      auditTrail: [
        {
          action: 'ALERT_CREATED',
          performedBy: 'system',
          timestamp: new Date(),
          notes: `Auto-generated from ${data.triggeredRules.length} triggered rules`,
        },
      ],
    });

    const saved = await this.alertRepo.save(alert);

    // Audit log
    await this.auditService.logAmlEvent(
      tenantId,
      ComplianceAuditAction.AML_ALERT_CREATED,
      {
        playerId,
        alertId: saved.id,
        description: `AML alert created: ${data.alertType} (${data.severity})`,
        metadata: {
          alertType: data.alertType,
          severity: data.severity,
          riskScore: data.riskScore,
          triggeredRulesCount: data.triggeredRules.length,
        },
        jurisdiction: data.jurisdiction,
      },
    );

    this.logger.warn(
      `AML Alert created: ${saved.id} for player ${playerId} - ${data.alertType} (${data.severity})`,
    );

    return saved;
  }

  /**
   * Get alerts with filters and pagination
   */
  async getAlerts(
    tenantId: string,
    filters: AlertFiltersDto,
  ): Promise<{
    data: AmlAlert[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const { status, severity, alertType, playerId, dateFrom, dateTo, page = 0, limit = 20 } = filters;

    const qb = this.alertRepo.createQueryBuilder('alert')
      .where('alert.tenantId = :tenantId', { tenantId });

    if (status) {
      qb.andWhere('alert.status = :status', { status });
    }
    if (severity) {
      qb.andWhere('alert.severity = :severity', { severity });
    }
    if (alertType) {
      qb.andWhere('alert.alertType = :alertType', { alertType });
    }
    if (playerId) {
      qb.andWhere('alert.playerId = :playerId', { playerId });
    }
    if (dateFrom) {
      qb.andWhere('alert.createdAt >= :dateFrom', { dateFrom: new Date(dateFrom) });
    }
    if (dateTo) {
      qb.andWhere('alert.createdAt <= :dateTo', { dateTo: new Date(dateTo) });
    }

    qb.orderBy('alert.createdAt', 'DESC');

    const total = await qb.getCount();
    qb.skip(page * limit).take(limit);

    const data = await qb.getMany();

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get a single alert
   */
  async getAlert(alertId: string): Promise<AmlAlert> {
    const alert = await this.alertRepo.findOne({ where: { id: alertId } });
    if (!alert) {
      throw new NotFoundException(`Alert ${alertId} not found`);
    }
    return alert;
  }

  /**
   * Update alert status
   */
  async updateAlertStatus(
    alertId: string,
    status: AlertStatus,
    updatedBy: string,
    notes?: string,
    sarReferenceNumber?: string,
  ): Promise<AmlAlert> {
    const alert = await this.getAlert(alertId);
    const previousStatus = alert.status;

    alert.status = status;
    alert.reviewedBy = updatedBy;
    alert.reviewedAt = new Date();
    alert.reviewNotes = notes || alert.reviewNotes;

    if (status === AlertStatus.SAR_FILED && sarReferenceNumber) {
      alert.sarReferenceNumber = sarReferenceNumber;
      alert.sarFiledAt = new Date();
    }

    if (status === AlertStatus.CLOSED || status === AlertStatus.DISMISSED) {
      alert.closedAt = new Date();
    }

    alert.auditTrail = [
      ...(alert.auditTrail || []),
      {
        action: 'STATUS_UPDATED',
        performedBy: updatedBy,
        timestamp: new Date(),
        previousStatus,
        newStatus: status,
        notes,
      },
    ];

    const saved = await this.alertRepo.save(alert);

    // Audit log
    const auditAction = status === AlertStatus.SAR_FILED
      ? ComplianceAuditAction.AML_SAR_FILED
      : status === AlertStatus.DISMISSED
        ? ComplianceAuditAction.AML_ALERT_DISMISSED
        : status === AlertStatus.ESCALATED
          ? ComplianceAuditAction.AML_ALERT_ESCALATED
          : ComplianceAuditAction.AML_ALERT_REVIEWED;

    await this.auditService.logAmlEvent(
      alert.tenantId,
      auditAction,
      {
        playerId: alert.playerId,
        alertId,
        performedBy: updatedBy,
        description: `Alert status changed: ${previousStatus} -> ${status}`,
        metadata: { previousStatus, newStatus: status, notes, sarReferenceNumber },
        jurisdiction: alert.jurisdiction || undefined,
      },
    );

    return saved;
  }

  /**
   * Assign alert to reviewer
   */
  async assignAlert(
    alertId: string,
    assignedTo: string,
    assignedBy: string,
  ): Promise<AmlAlert> {
    const alert = await this.getAlert(alertId);

    alert.assignedTo = assignedTo;
    alert.assignedAt = new Date();

    if (alert.status === AlertStatus.OPEN) {
      alert.status = AlertStatus.UNDER_REVIEW;
    }

    alert.auditTrail = [
      ...(alert.auditTrail || []),
      {
        action: 'ALERT_ASSIGNED',
        performedBy: assignedBy,
        timestamp: new Date(),
        notes: `Assigned to ${assignedTo}`,
      },
    ];

    return this.alertRepo.save(alert);
  }

  /**
   * Get alert statistics
   */
  async getAlertStatistics(tenantId: string): Promise<{
    total: number;
    byStatus: Record<string, number>;
    bySeverity: Record<string, number>;
    openCritical: number;
    averageResolutionTime: number;
  }> {
    const qb = this.alertRepo.createQueryBuilder('alert')
      .where('alert.tenantId = :tenantId', { tenantId });

    const total = await qb.clone().getCount();

    const byStatus = await qb.clone()
      .select('alert.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('alert.status')
      .getRawMany();

    const bySeverity = await qb.clone()
      .select('alert.severity', 'severity')
      .addSelect('COUNT(*)', 'count')
      .groupBy('alert.severity')
      .getRawMany();

    const openCritical = await qb.clone()
      .andWhere('alert.status = :status', { status: AlertStatus.OPEN })
      .andWhere('alert.severity = :severity', { severity: AlertSeverity.CRITICAL })
      .getCount();

    const statusMap: Record<string, number> = {};
    byStatus.forEach((row) => {
      statusMap[row.status] = parseInt(row.count, 10);
    });

    const severityMap: Record<string, number> = {};
    bySeverity.forEach((row) => {
      severityMap[row.severity] = parseInt(row.count, 10);
    });

    return {
      total,
      byStatus: statusMap,
      bySeverity: severityMap,
      openCritical,
      averageResolutionTime: 0, // Would calculate from closed alerts
    };
  }

  /**
   * Perform combined screening (PEP + Sanctions)
   */
  async screenPlayer(
    tenantId: string,
    playerId: string,
    playerData: PlayerScreeningData,
  ): Promise<{
    pepResult: any;
    sanctionsResult: any;
    overallStatus: string;
    blocked: boolean;
  }> {
    const [pepResult, sanctionsResult] = await Promise.all([
      this.pepScreening.screenPlayer(tenantId, playerId, playerData),
      this.sanctionsScreening.screenPlayer(tenantId, playerId, playerData),
    ]);

    // Determine overall status
    const blocked = await this.sanctionsScreening.isBlocked(tenantId, playerId);
    let overallStatus = 'CLEAR';

    if (sanctionsResult.status !== 'CLEAR') {
      overallStatus = sanctionsResult.status;
    } else if (pepResult.status !== 'CLEAR') {
      overallStatus = pepResult.status;
    }

    return {
      pepResult,
      sanctionsResult,
      overallStatus,
      blocked,
    };
  }

  /**
   * Determine alert type from triggered rules
   */
  private determineAlertType(triggeredRules: RuleResult[]): AlertType {
    const ruleIds = triggeredRules.map((r) => r.ruleId);

    if (ruleIds.some((id) => id.startsWith('PAT001'))) {
      return AlertType.STRUCTURING_SUSPECTED;
    }
    if (ruleIds.some((id) => id.startsWith('VEL'))) {
      return AlertType.VELOCITY_BREACH;
    }
    if (ruleIds.some((id) => id.startsWith('THR001'))) {
      return AlertType.THRESHOLD_BREACH;
    }
    if (ruleIds.some((id) => id.startsWith('PAT'))) {
      return AlertType.SUSPICIOUS_PATTERN;
    }
    if (ruleIds.some((id) => id === 'PAT006')) {
      return AlertType.HIGH_RISK_PLAYER;
    }
    if (ruleIds.some((id) => id === 'PAT007')) {
      return AlertType.HIGH_RISK_PLAYER;
    }
    if (ruleIds.some((id) => id === 'THR003')) {
      return AlertType.SOF_REQUIRED;
    }

    return AlertType.SUSPICIOUS_ACTIVITY;
  }
}
