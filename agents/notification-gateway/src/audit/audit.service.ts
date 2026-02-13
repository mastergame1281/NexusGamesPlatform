import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('audit_logs')
@Index(['playerId', 'createdAt'])
@Index(['action', 'createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  @Index()
  action: string;

  @Column('uuid', { nullable: true })
  @Index()
  playerId: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown>;

  @Column({ length: 50, nullable: true })
  ipAddress: string;

  @Column({ length: 500, nullable: true })
  userAgent: string;

  @CreateDateColumn()
  createdAt: Date;
}

export interface AuditLogEntry {
  action: string;
  playerId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepo: Repository<AuditLog>,
  ) {}

  /**
   * Log an audit event
   */
  async log(entry: AuditLogEntry): Promise<AuditLog | null> {
    try {
      const auditLog = this.auditLogRepo.create({
        action: entry.action,
        playerId: entry.playerId || null,
        metadata: entry.metadata || {},
        ipAddress: entry.ipAddress,
        userAgent: entry.userAgent,
      });

      const saved = await this.auditLogRepo.save(auditLog);

      this.logger.debug(
        `Audit: ${entry.action}${entry.playerId ? ` (player: ${entry.playerId})` : ''}`,
      );

      return saved;
    } catch (error) {
      this.logger.error(`Failed to write audit log: ${error.message}`);
      return null;
    }
  }

  /**
   * Get audit logs for a player (for GDPR data export)
   */
  async getPlayerAuditLogs(
    playerId: string,
    limit = 100,
    offset = 0,
  ): Promise<AuditLog[]> {
    return this.auditLogRepo.find({
      where: { playerId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
  }

  /**
   * Get audit logs by action
   */
  async getByAction(
    action: string,
    limit = 100,
    offset = 0,
  ): Promise<AuditLog[]> {
    return this.auditLogRepo.find({
      where: { action },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
  }

  /**
   * Get recent audit logs
   */
  async getRecentLogs(limit = 100): Promise<AuditLog[]> {
    return this.auditLogRepo.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  /**
   * Delete audit logs for a player (GDPR right to erasure)
   * Note: Some audit logs may need to be retained for regulatory compliance
   */
  async deletePlayerLogs(
    playerId: string,
    retainRegulatory = true,
  ): Promise<number> {
    // Regulatory actions that must be retained
    const regulatoryActions = [
      'rg_message_sent',
      'consent_recorded',
      'self_exclusion_activated',
    ];

    let query = this.auditLogRepo.createQueryBuilder().delete();

    if (retainRegulatory) {
      query = query
        .where('playerId = :playerId', { playerId })
        .andWhere('action NOT IN (:...actions)', { actions: regulatoryActions });
    } else {
      query = query.where('playerId = :playerId', { playerId });
    }

    const result = await query.execute();
    return result.affected ?? 0;
  }
}
