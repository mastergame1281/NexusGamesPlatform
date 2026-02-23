import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, Between, IsNull, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  Discrepancy,
  DiscrepancyStatus,
  DiscrepancyType,
  DiscrepancySeverity,
  ResolutionType,
} from '../entities/discrepancy.entity';
import { ReconciliationRecord, RecordMatchStatus } from '../entities/reconciliation-record.entity';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';

export interface DiscrepancyFilters {
  status?: DiscrepancyStatus | DiscrepancyStatus[];
  type?: DiscrepancyType | DiscrepancyType[];
  severity?: DiscrepancySeverity | DiscrepancySeverity[];
  providerId?: string;
  tenantId?: string;
  assignedTo?: string;
  batchId?: string;
  fromDate?: Date;
  toDate?: Date;
  minAmount?: number;
  maxAmount?: number;
  overdue?: boolean;
}

export interface DiscrepancyStats {
  total: number;
  byStatus: Record<DiscrepancyStatus, number>;
  byType: Record<DiscrepancyType, number>;
  bySeverity: Record<DiscrepancySeverity, number>;
  overdue: number;
  totalAmountAtRisk: string;
  avgResolutionDays: number;
  resolvedToday: number;
}

export interface ResolveDiscrepancyDto {
  resolutionType: ResolutionType;
  resolutionNotes: string;
  resolutionAmount?: string;
  resolvedBy: string;
}

export interface EscalateDiscrepancyDto {
  escalatedBy: string;
  escalateTo?: string;
  reason: string;
}

@Injectable()
export class DiscrepancyService {
  private readonly logger = new Logger(DiscrepancyService.name);

  constructor(
    @InjectRepository(Discrepancy)
    private readonly discrepancyRepo: Repository<Discrepancy>,
    @InjectRepository(ReconciliationRecord)
    private readonly recordRepo: Repository<ReconciliationRecord>,
    private readonly eventEmitter: EventEmitter2,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Get discrepancies with filters
   */
  async getDiscrepancies(
    filters: DiscrepancyFilters,
    page = 1,
    limit = 20,
  ): Promise<{ items: Discrepancy[]; total: number; page: number; pages: number }> {
    const query = this.discrepancyRepo.createQueryBuilder('discrepancy');

    if (filters.status) {
      const statuses = Array.isArray(filters.status) ? filters.status : [filters.status];
      query.andWhere('discrepancy.status IN (:...statuses)', { statuses });
    }

    if (filters.type) {
      const types = Array.isArray(filters.type) ? filters.type : [filters.type];
      query.andWhere('discrepancy.type IN (:...types)', { types });
    }

    if (filters.severity) {
      const severities = Array.isArray(filters.severity) ? filters.severity : [filters.severity];
      query.andWhere('discrepancy.severity IN (:...severities)', { severities });
    }

    if (filters.providerId) {
      query.andWhere('discrepancy.providerId = :providerId', { providerId: filters.providerId });
    }

    if (filters.tenantId) {
      query.andWhere('discrepancy.tenantId = :tenantId', { tenantId: filters.tenantId });
    }

    if (filters.assignedTo) {
      query.andWhere('discrepancy.assignedTo = :assignedTo', { assignedTo: filters.assignedTo });
    }

    if (filters.batchId) {
      query.andWhere('discrepancy.batchId = :batchId', { batchId: filters.batchId });
    }

    if (filters.fromDate) {
      query.andWhere('discrepancy.createdAt >= :fromDate', { fromDate: filters.fromDate });
    }

    if (filters.toDate) {
      query.andWhere('discrepancy.createdAt <= :toDate', { toDate: filters.toDate });
    }

    if (filters.minAmount) {
      query.andWhere('ABS(CAST(discrepancy.amountDifference AS DECIMAL)) >= :minAmount', {
        minAmount: filters.minAmount,
      });
    }

    if (filters.maxAmount) {
      query.andWhere('ABS(CAST(discrepancy.amountDifference AS DECIMAL)) <= :maxAmount', {
        maxAmount: filters.maxAmount,
      });
    }

    if (filters.overdue) {
      query.andWhere('discrepancy.dueDate < :now', { now: new Date() });
      query.andWhere('discrepancy.status NOT IN (:...resolvedStatuses)', {
        resolvedStatuses: [DiscrepancyStatus.RESOLVED, DiscrepancyStatus.WRITTEN_OFF],
      });
    }

    query.orderBy('discrepancy.severity', 'DESC')
      .addOrderBy('discrepancy.createdAt', 'ASC');

    const total = await query.getCount();
    const items = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return {
      items,
      total,
      page,
      pages: Math.ceil(total / limit),
    };
  }

  /**
   * Get discrepancy statistics
   */
  async getStats(tenantId?: string, providerId?: string): Promise<DiscrepancyStats> {
    const baseWhere: any = {};
    if (tenantId) baseWhere.tenantId = tenantId;
    if (providerId) baseWhere.providerId = providerId;

    const total = await this.discrepancyRepo.count({ where: baseWhere });

    // By status
    const statusCounts = await this.discrepancyRepo
      .createQueryBuilder('d')
      .select('d.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where(tenantId ? 'd.tenantId = :tenantId' : '1=1', { tenantId })
      .andWhere(providerId ? 'd.providerId = :providerId' : '1=1', { providerId })
      .groupBy('d.status')
      .getRawMany();

    const byStatus = Object.values(DiscrepancyStatus).reduce((acc, status) => {
      acc[status] = 0;
      return acc;
    }, {} as Record<DiscrepancyStatus, number>);

    statusCounts.forEach(row => {
      byStatus[row.status as DiscrepancyStatus] = parseInt(row.count);
    });

    // By type
    const typeCounts = await this.discrepancyRepo
      .createQueryBuilder('d')
      .select('d.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where(tenantId ? 'd.tenantId = :tenantId' : '1=1', { tenantId })
      .andWhere(providerId ? 'd.providerId = :providerId' : '1=1', { providerId })
      .groupBy('d.type')
      .getRawMany();

    const byType = Object.values(DiscrepancyType).reduce((acc, type) => {
      acc[type] = 0;
      return acc;
    }, {} as Record<DiscrepancyType, number>);

    typeCounts.forEach(row => {
      byType[row.type as DiscrepancyType] = parseInt(row.count);
    });

    // By severity
    const severityCounts = await this.discrepancyRepo
      .createQueryBuilder('d')
      .select('d.severity', 'severity')
      .addSelect('COUNT(*)', 'count')
      .where(tenantId ? 'd.tenantId = :tenantId' : '1=1', { tenantId })
      .andWhere(providerId ? 'd.providerId = :providerId' : '1=1', { providerId })
      .groupBy('d.severity')
      .getRawMany();

    const bySeverity = Object.values(DiscrepancySeverity).reduce((acc, severity) => {
      acc[severity] = 0;
      return acc;
    }, {} as Record<DiscrepancySeverity, number>);

    severityCounts.forEach(row => {
      bySeverity[row.severity as DiscrepancySeverity] = parseInt(row.count);
    });

    // Overdue count
    const overdue = await this.discrepancyRepo.count({
      where: {
        ...baseWhere,
        dueDate: LessThan(new Date()),
        status: In([
          DiscrepancyStatus.OPEN,
          DiscrepancyStatus.UNDER_INVESTIGATION,
          DiscrepancyStatus.PENDING_PROVIDER,
          DiscrepancyStatus.PENDING_INTERNAL,
        ]),
      },
    });

    // Total amount at risk
    const amountResult = await this.discrepancyRepo
      .createQueryBuilder('d')
      .select('SUM(ABS(CAST(d.amountDifference AS DECIMAL)))', 'total')
      .where('d.status NOT IN (:...resolved)', {
        resolved: [DiscrepancyStatus.RESOLVED, DiscrepancyStatus.WRITTEN_OFF],
      })
      .andWhere(tenantId ? 'd.tenantId = :tenantId' : '1=1', { tenantId })
      .andWhere(providerId ? 'd.providerId = :providerId' : '1=1', { providerId })
      .getRawOne();

    // Average resolution time
    const avgResult = await this.discrepancyRepo
      .createQueryBuilder('d')
      .select('AVG(EXTRACT(DAY FROM (d.resolvedAt - d.createdAt)))', 'avgDays')
      .where('d.resolvedAt IS NOT NULL')
      .andWhere(tenantId ? 'd.tenantId = :tenantId' : '1=1', { tenantId })
      .andWhere(providerId ? 'd.providerId = :providerId' : '1=1', { providerId })
      .getRawOne();

    // Resolved today
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const resolvedToday = await this.discrepancyRepo.count({
      where: {
        ...baseWhere,
        status: In([DiscrepancyStatus.RESOLVED, DiscrepancyStatus.WRITTEN_OFF]),
        resolvedAt: Between(todayStart, new Date()),
      },
    });

    return {
      total,
      byStatus,
      byType,
      bySeverity,
      overdue,
      totalAmountAtRisk: amountResult?.total?.toString() || '0',
      avgResolutionDays: Math.round(parseFloat(avgResult?.avgDays || '0')),
      resolvedToday,
    };
  }

  /**
   * Get discrepancy by ID
   */
  async getById(id: string, tenantId?: string): Promise<Discrepancy> {
    const where: any = { id };
    if (tenantId) where.tenantId = tenantId;
    const discrepancy = await this.discrepancyRepo.findOne({
      where,
      relations: ['record', 'batch'],
    });

    if (!discrepancy) {
      throw new NotFoundException(`Discrepancy ${id} not found`);
    }

    return discrepancy;
  }

  /**
   * Assign discrepancy to user
   */
  async assign(
    id: string,
    assignTo: string,
    assignedBy: string,
    tenantId?: string,
  ): Promise<Discrepancy> {
    const discrepancy = await this.getById(id, tenantId);

    const previousAssignee = discrepancy.assignedTo;

    discrepancy.assignedTo = assignTo;
    discrepancy.assignedAt = new Date();

    if (discrepancy.status === DiscrepancyStatus.OPEN) {
      discrepancy.status = DiscrepancyStatus.UNDER_INVESTIGATION;
    }

    discrepancy.auditTrail = discrepancy.auditTrail || [];
    discrepancy.auditTrail.push({
      action: 'ASSIGNED',
      performedBy: assignedBy,
      performedAt: new Date(),
      previousStatus: discrepancy.status,
      newStatus: discrepancy.status,
      details: { previousAssignee, newAssignee: assignTo },
    });

    return this.discrepancyRepo.save(discrepancy);
  }

  /**
   * Update discrepancy status
   */
  async updateStatus(
    id: string,
    newStatus: DiscrepancyStatus,
    updatedBy: string,
    notes?: string,
    tenantId?: string,
  ): Promise<Discrepancy> {
    const discrepancy = await this.getById(id, tenantId);
    const previousStatus = discrepancy.status;

    if (!this.canTransitionTo(previousStatus, newStatus)) {
      throw new BadRequestException(
        `Cannot transition from ${previousStatus} to ${newStatus}`
      );
    }

    discrepancy.status = newStatus;

    if (notes) {
      discrepancy.comments = discrepancy.comments || [];
      discrepancy.comments.push({
        userId: updatedBy,
        userName: updatedBy,
        comment: notes,
        timestamp: new Date(),
        isInternal: true,
      });
    }

    discrepancy.auditTrail = discrepancy.auditTrail || [];
    discrepancy.auditTrail.push({
      action: 'STATUS_CHANGED',
      performedBy: updatedBy,
      performedAt: new Date(),
      previousStatus,
      newStatus,
      details: { notes },
    });

    return this.discrepancyRepo.save(discrepancy);
  }

  /**
   * Resolve discrepancy
   */
  async resolve(id: string, dto: ResolveDiscrepancyDto, tenantId?: string): Promise<Discrepancy> {
    const discrepancy = await this.getById(id, tenantId);

    if (discrepancy.status === DiscrepancyStatus.RESOLVED ||
        discrepancy.status === DiscrepancyStatus.WRITTEN_OFF) {
      throw new BadRequestException('Discrepancy is already resolved');
    }

    const previousStatus = discrepancy.status;

    discrepancy.status = dto.resolutionType === ResolutionType.WRITE_OFF
      ? DiscrepancyStatus.WRITTEN_OFF
      : DiscrepancyStatus.RESOLVED;
    discrepancy.resolutionType = dto.resolutionType;
    discrepancy.resolutionNotes = dto.resolutionNotes;
    if (dto.resolutionAmount) {
      discrepancy.resolutionAmount = dto.resolutionAmount;
    }
    discrepancy.resolvedBy = dto.resolvedBy;
    discrepancy.resolvedAt = new Date();

    discrepancy.auditTrail = discrepancy.auditTrail || [];
    discrepancy.auditTrail.push({
      action: 'RESOLVED',
      performedBy: dto.resolvedBy,
      performedAt: new Date(),
      previousStatus,
      newStatus: discrepancy.status,
      details: {
        resolutionType: dto.resolutionType,
        resolutionAmount: dto.resolutionAmount,
        notes: dto.resolutionNotes,
      },
    });

    const saved = await this.discrepancyRepo.save(discrepancy);

    // Update related record if exists
    if (discrepancy.recordId) {
      await this.recordRepo.update(discrepancy.recordId, {
        matchStatus: dto.resolutionType === ResolutionType.WRITE_OFF
          ? RecordMatchStatus.WRITTEN_OFF
          : RecordMatchStatus.MANUALLY_MATCHED,
      });
    }

    // Emit event
    this.eventEmitter.emit('discrepancy.resolved', {
      discrepancyId: discrepancy.id,
      discrepancyReference: discrepancy.discrepancyReference,
      resolutionType: dto.resolutionType,
      resolvedBy: dto.resolvedBy,
    });

    return saved;
  }

  /**
   * Escalate discrepancy
   */
  async escalate(id: string, dto: EscalateDiscrepancyDto, tenantId?: string): Promise<Discrepancy> {
    const discrepancy = await this.getById(id, tenantId);

    if (discrepancy.status === DiscrepancyStatus.RESOLVED ||
        discrepancy.status === DiscrepancyStatus.WRITTEN_OFF) {
      throw new BadRequestException('Cannot escalate resolved discrepancy');
    }

    const previousStatus = discrepancy.status;

    discrepancy.status = DiscrepancyStatus.ESCALATED;
    discrepancy.escalatedAt = new Date();
    if (dto.escalateTo) {
      discrepancy.escalatedTo = dto.escalateTo;
    }

    // Upgrade severity
    if (discrepancy.severity === DiscrepancySeverity.LOW) {
      discrepancy.severity = DiscrepancySeverity.MEDIUM;
    } else if (discrepancy.severity === DiscrepancySeverity.MEDIUM) {
      discrepancy.severity = DiscrepancySeverity.HIGH;
    } else if (discrepancy.severity === DiscrepancySeverity.HIGH) {
      discrepancy.severity = DiscrepancySeverity.CRITICAL;
    }

    // Extend due date
    discrepancy.dueDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

    if (dto.escalateTo) {
      discrepancy.assignedTo = dto.escalateTo;
      discrepancy.assignedAt = new Date();
    }

    discrepancy.comments = discrepancy.comments || [];
    discrepancy.comments.push({
      userId: dto.escalatedBy,
      userName: dto.escalatedBy,
      comment: `Escalated: ${dto.reason}`,
      timestamp: new Date(),
      isInternal: true,
    });

    discrepancy.auditTrail = discrepancy.auditTrail || [];
    discrepancy.auditTrail.push({
      action: 'ESCALATED',
      performedBy: dto.escalatedBy,
      performedAt: new Date(),
      previousStatus,
      newStatus: DiscrepancyStatus.ESCALATED,
      details: {
        reason: dto.reason,
        escalatedTo: dto.escalateTo,
        newSeverity: discrepancy.severity,
      },
    });

    const saved = await this.discrepancyRepo.save(discrepancy);

    // Notify
    await this.kafkaProducer.emit('notifications.internal', discrepancy.id, {
      type: 'DISCREPANCY_ESCALATED',
      targetUser: dto.escalateTo,
      title: 'Discrepancy Escalated',
      message: `Discrepancy ${discrepancy.discrepancyReference} has been escalated: ${dto.reason}`,
      data: {
        discrepancyId: discrepancy.id,
        reference: discrepancy.discrepancyReference,
        type: discrepancy.type,
        severity: discrepancy.severity,
        amount: discrepancy.amountDifference,
      },
      priority: 'high',
      timestamp: new Date().toISOString(),
    });

    return saved;
  }

  /**
   * Add comment to discrepancy
   */
  async addComment(
    id: string,
    userId: string,
    userName: string,
    comment: string,
    isInternal = true,
    tenantId?: string,
  ): Promise<Discrepancy> {
    const discrepancy = await this.getById(id, tenantId);

    discrepancy.comments = discrepancy.comments || [];
    discrepancy.comments.push({
      userId,
      userName,
      comment,
      timestamp: new Date(),
      isInternal,
    });

    return this.discrepancyRepo.save(discrepancy);
  }

  /**
   * Add evidence to discrepancy
   */
  async addEvidence(
    id: string,
    evidence: {
      type: string;
      url: string;
      description: string;
      uploadedBy: string;
    },
    tenantId?: string,
  ): Promise<Discrepancy> {
    const discrepancy = await this.getById(id, tenantId);

    discrepancy.evidence = discrepancy.evidence || [];
    discrepancy.evidence.push({
      ...evidence,
      uploadedAt: new Date(),
    });

    discrepancy.auditTrail = discrepancy.auditTrail || [];
    discrepancy.auditTrail.push({
      action: 'EVIDENCE_ADDED',
      performedBy: evidence.uploadedBy,
      performedAt: new Date(),
      previousStatus: discrepancy.status,
      newStatus: discrepancy.status,
      details: { evidenceType: evidence.type, description: evidence.description },
    });

    return this.discrepancyRepo.save(discrepancy);
  }

  /**
   * Update aging for all open discrepancies
   */
  async updateAging(tenantId?: string): Promise<number> {
    const where: any = {
      status: In([
        DiscrepancyStatus.OPEN,
        DiscrepancyStatus.UNDER_INVESTIGATION,
        DiscrepancyStatus.PENDING_PROVIDER,
        DiscrepancyStatus.PENDING_INTERNAL,
        DiscrepancyStatus.ESCALATED,
      ]),
    };
    if (tenantId) where.tenantId = tenantId;
    const openDiscrepancies = await this.discrepancyRepo.find({ where });

    let updated = 0;
    const now = new Date();

    for (const discrepancy of openDiscrepancies) {
      const ageDays = Math.floor(
        (now.getTime() - discrepancy.createdAt.getTime()) / (1000 * 60 * 60 * 24)
      );

      if (discrepancy.ageDays !== ageDays) {
        discrepancy.ageDays = ageDays;
        await this.discrepancyRepo.save(discrepancy);
        updated++;
      }
    }

    return updated;
  }

  /**
   * Check valid status transitions
   */
  private canTransitionTo(current: DiscrepancyStatus, target: DiscrepancyStatus): boolean {
    const validTransitions: Record<DiscrepancyStatus, DiscrepancyStatus[]> = {
      [DiscrepancyStatus.OPEN]: [
        DiscrepancyStatus.UNDER_INVESTIGATION,
        DiscrepancyStatus.PENDING_PROVIDER,
        DiscrepancyStatus.PENDING_INTERNAL,
        DiscrepancyStatus.RESOLVED,
        DiscrepancyStatus.WRITTEN_OFF,
        DiscrepancyStatus.ESCALATED,
      ],
      [DiscrepancyStatus.UNDER_INVESTIGATION]: [
        DiscrepancyStatus.PENDING_PROVIDER,
        DiscrepancyStatus.PENDING_INTERNAL,
        DiscrepancyStatus.RESOLVED,
        DiscrepancyStatus.WRITTEN_OFF,
        DiscrepancyStatus.ESCALATED,
      ],
      [DiscrepancyStatus.PENDING_PROVIDER]: [
        DiscrepancyStatus.UNDER_INVESTIGATION,
        DiscrepancyStatus.RESOLVED,
        DiscrepancyStatus.WRITTEN_OFF,
        DiscrepancyStatus.ESCALATED,
      ],
      [DiscrepancyStatus.PENDING_INTERNAL]: [
        DiscrepancyStatus.UNDER_INVESTIGATION,
        DiscrepancyStatus.RESOLVED,
        DiscrepancyStatus.WRITTEN_OFF,
        DiscrepancyStatus.ESCALATED,
      ],
      [DiscrepancyStatus.ESCALATED]: [
        DiscrepancyStatus.UNDER_INVESTIGATION,
        DiscrepancyStatus.RESOLVED,
        DiscrepancyStatus.WRITTEN_OFF,
      ],
      [DiscrepancyStatus.RESOLVED]: [],
      [DiscrepancyStatus.WRITTEN_OFF]: [],
    };

    return validTransitions[current]?.includes(target) ?? false;
  }
}
