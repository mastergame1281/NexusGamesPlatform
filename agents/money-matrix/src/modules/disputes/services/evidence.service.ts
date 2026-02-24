import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import {
  DisputeEvidence,
  EvidenceType,
  EvidenceSource,
} from '../entities/dispute-evidence.entity';
import { Dispute } from '../entities/dispute.entity';
import { DisputeService } from './dispute.service';
import { TimelineEventType } from '../entities/dispute-timeline.entity';

export interface AddEvidenceDto {
  type: EvidenceType;
  source?: EvidenceSource;
  title: string;
  description?: string;
  fileName?: string;
  filePath?: string;
  fileSize?: number;
  mimeType?: string;
  fileUrl?: string;
  uploadedBy: string;
  content?: string;
  isConfidential?: boolean;
  metadata?: Record<string, any>;
}

export interface VerifyEvidenceDto {
  isVerified: boolean;
  verifiedBy: string;
  verificationNotes?: string;
}

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'video/mp4',
  'video/webm',
];

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

@Injectable()
export class EvidenceService {
  private readonly logger = new Logger(EvidenceService.name);

  constructor(
    @InjectRepository(DisputeEvidence)
    private readonly evidenceRepo: Repository<DisputeEvidence>,
    @InjectRepository(Dispute)
    private readonly disputeRepo: Repository<Dispute>,
    private readonly disputeService: DisputeService,
  ) {}

  /**
   * Add evidence to a dispute
   */
  async addEvidence(disputeId: string, dto: AddEvidenceDto, tenantId?: string): Promise<DisputeEvidence> {
    // Verify dispute exists (and belongs to tenant if tenantId provided)
    if (tenantId) {
      await this.disputeService.getDispute(disputeId, tenantId);
    }
    const dispute = await this.disputeRepo.findOne({ where: { id: disputeId } });
    if (!dispute) {
      throw new NotFoundException(`Dispute ${disputeId} not found`);
    }

    // Validate file if provided
    if (dto.mimeType && !ALLOWED_MIME_TYPES.includes(dto.mimeType)) {
      throw new BadRequestException(`File type ${dto.mimeType} is not allowed`);
    }

    if (dto.fileSize && dto.fileSize > MAX_FILE_SIZE) {
      throw new BadRequestException(`File size exceeds maximum allowed (${MAX_FILE_SIZE / 1024 / 1024}MB)`);
    }

    const evidence = this.evidenceRepo.create({
      disputeId,
      evidenceReference: `EVI-${uuidv4().substring(0, 8).toUpperCase()}`,
      type: dto.type,
      source: dto.source || EvidenceSource.PLAYER,
      title: dto.title,
      description: dto.description,
      fileName: dto.fileName,
      filePath: dto.filePath,
      fileSize: dto.fileSize,
      mimeType: dto.mimeType,
      fileUrl: dto.fileUrl,
      uploadedBy: dto.uploadedBy,
      uploadedAt: new Date(),
      content: dto.content,
      isConfidential: dto.isConfidential || false,
      metadata: dto.metadata,
    });

    const saved = await this.evidenceRepo.save(evidence);

    // Update dispute evidence count
    dispute.evidenceCount = (dispute.evidenceCount || 0) + 1;
    await this.disputeRepo.save(dispute);

    // Add timeline event
    await this.disputeService.addTimelineEvent(disputeId, {
      eventType: TimelineEventType.EVIDENCE_ADDED,
      title: 'Evidence Added',
      description: `${dto.type} evidence: ${dto.title}`,
      actorId: dto.uploadedBy,
      actorType: dto.source === EvidenceSource.PLAYER ? 'PLAYER' : 'STAFF',
      isVisibleToPlayer: !dto.isConfidential,
      metadata: { evidenceId: saved.id, evidenceType: dto.type },
    });

    this.logger.log(`Added evidence ${saved.evidenceReference} to dispute ${disputeId}`);

    return saved;
  }

  /**
   * Get evidence by ID
   */
  async getEvidence(evidenceId: string, tenantId?: string): Promise<DisputeEvidence> {
    const evidence = await this.evidenceRepo.findOne({
      where: { id: evidenceId },
      relations: ['dispute'],
    });

    if (!evidence) {
      throw new NotFoundException(`Evidence ${evidenceId} not found`);
    }

    if (tenantId) {
      await this.disputeService.getDispute(evidence.disputeId, tenantId);
    }

    return evidence;
  }

  /**
   * Get all evidence for a dispute
   */
  async getDisputeEvidence(
    disputeId: string,
    includeConfidential = false,
    tenantId?: string,
  ): Promise<DisputeEvidence[]> {
    if (tenantId) {
      await this.disputeService.getDispute(disputeId, tenantId);
    }

    const where: any = { disputeId };
    if (!includeConfidential) {
      where.isConfidential = false;
    }

    return this.evidenceRepo.find({
      where,
      order: { uploadedAt: 'ASC' },
    });
  }

  /**
   * Verify evidence
   */
  async verifyEvidence(evidenceId: string, dto: VerifyEvidenceDto, tenantId?: string): Promise<DisputeEvidence> {
    const evidence = await this.getEvidence(evidenceId, tenantId);

    evidence.isVerified = dto.isVerified;
    evidence.verifiedBy = dto.verifiedBy;
    evidence.verifiedAt = new Date();
    if (dto.verificationNotes !== undefined) {
      evidence.verificationNotes = dto.verificationNotes;
    }

    const saved = await this.evidenceRepo.save(evidence);

    await this.disputeService.addTimelineEvent(evidence.disputeId, {
      eventType: TimelineEventType.EVIDENCE_VERIFIED,
      title: `Evidence ${dto.isVerified ? 'Verified' : 'Rejected'}`,
      description: dto.verificationNotes || `Evidence ${evidence.title} ${dto.isVerified ? 'verified' : 'rejected'}`,
      actorId: dto.verifiedBy,
      actorType: 'STAFF',
      isVisibleToPlayer: false,
      metadata: { evidenceId, verified: dto.isVerified },
    });

    return saved;
  }

  /**
   * Delete evidence
   */
  async deleteEvidence(evidenceId: string, deletedBy: string, tenantId?: string): Promise<void> {
    const evidence = await this.getEvidence(evidenceId, tenantId);
    const disputeId = evidence.disputeId;

    await this.evidenceRepo.remove(evidence);

    // Update dispute evidence count
    const dispute = await this.disputeRepo.findOne({ where: { id: disputeId } });
    if (dispute) {
      dispute.evidenceCount = Math.max(0, (dispute.evidenceCount || 1) - 1);
      await this.disputeRepo.save(dispute);
    }

    this.logger.log(`Deleted evidence ${evidenceId} from dispute ${disputeId} by ${deletedBy}`);
  }

  /**
   * Add system-generated evidence
   */
  async addSystemEvidence(
    disputeId: string,
    type: EvidenceType,
    title: string,
    content: string,
    metadata?: Record<string, any>,
  ): Promise<DisputeEvidence> {
    return this.addEvidence(disputeId, {
      type,
      source: EvidenceSource.SYSTEM,
      title,
      content,
      uploadedBy: 'SYSTEM',
      isConfidential: true,
      metadata,
    });
  }

  /**
   * Get evidence statistics for a dispute
   */
  async getEvidenceStats(disputeId: string, tenantId?: string): Promise<{
    total: number;
    byType: Record<EvidenceType, number>;
    bySource: Record<EvidenceSource, number>;
    verified: number;
    unverified: number;
  }> {
    if (tenantId) {
      await this.disputeService.getDispute(disputeId, tenantId);
    }
    const evidence = await this.evidenceRepo.find({ where: { disputeId } });

    const byType = Object.values(EvidenceType).reduce((acc, type) => {
      acc[type] = evidence.filter(e => e.type === type).length;
      return acc;
    }, {} as Record<EvidenceType, number>);

    const bySource = Object.values(EvidenceSource).reduce((acc, source) => {
      acc[source] = evidence.filter(e => e.source === source).length;
      return acc;
    }, {} as Record<EvidenceSource, number>);

    return {
      total: evidence.length,
      byType,
      bySource,
      verified: evidence.filter(e => e.isVerified).length,
      unverified: evidence.filter(e => !e.isVerified).length,
    };
  }
}
