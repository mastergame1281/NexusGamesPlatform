import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog, AuditAction, AuditLevel } from './entities/audit-log.entity';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private auditRepo: Repository<AuditLog>,
  ) {}

  async log(data: {
    tenantId: string;
    action: AuditAction;
    entityType: string;
    entityId: string;
    playerId?: string;
    adminId?: string;
    oldValues?: any;
    newValues?: any;
    metadata?: any;
    ipAddress?: string;
    userAgent?: string;
    description?: string;
    level?: AuditLevel;
  }): Promise<AuditLog> {
    const log = this.auditRepo.create({
      ...data,
      level: data.level || AuditLevel.INFO,
    });

    return this.auditRepo.save(log);
  }

  async findByEntity(entityType: string, entityId: string): Promise<AuditLog[]> {
    return this.auditRepo.find({
      where: { entityType, entityId },
      order: { createdAt: 'DESC' },
    });
  }

  async findByPlayer(playerId: string): Promise<AuditLog[]> {
    return this.auditRepo.find({
      where: { playerId },
      order: { createdAt: 'DESC' },
    });
  }
}
