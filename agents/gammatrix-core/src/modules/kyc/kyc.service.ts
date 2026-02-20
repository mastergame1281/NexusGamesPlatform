import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KycDocument, DocumentType, VerificationStatus } from './entities/kyc-document.entity';
import { Player } from '../player/entities/player.entity';

@Injectable()
export class KycService {
  constructor(
    @InjectRepository(KycDocument)
    private kycRepo: Repository<KycDocument>,
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
  ) {}

  async findByPlayer(playerId: string, tenantId?: string): Promise<{ documents: KycDocument[] }> {
    const where: any = { playerId };
    if (tenantId) where.tenantId = tenantId;

    const documents = await this.kycRepo.find({
      where,
      order: { createdAt: 'DESC' },
    });

    return { documents };
  }

  async getPlayerVerificationStatus(
    playerId: string,
    tenantId?: string,
  ): Promise<{ verified: boolean; level: string; expiresAt: string | null }> {
    const where: any = { playerId };
    if (tenantId) where.tenantId = tenantId;

    const documents = await this.kycRepo.find({ where });

    const approvedDocs = documents.filter(d => d.status === VerificationStatus.APPROVED);
    const hasIdentity = approvedDocs.some(d =>
      [DocumentType.PASSPORT, DocumentType.DRIVERS_LICENSE, DocumentType.NATIONAL_ID].includes(d.documentType),
    );
    const hasAddress = approvedDocs.some(d =>
      [DocumentType.PROOF_OF_ADDRESS, DocumentType.UTILITY_BILL, DocumentType.BANK_STATEMENT].includes(d.documentType),
    );
    const hasSelfie = approvedDocs.some(d => d.documentType === DocumentType.SELFIE);

    let level = 'NONE';
    if (hasIdentity && hasAddress && hasSelfie) level = 'FULL';
    else if (hasIdentity && hasAddress) level = 'ENHANCED';
    else if (hasIdentity) level = 'BASIC';

    // Find the earliest expiry among approved identity docs
    const identityDocs = approvedDocs.filter(d =>
      [DocumentType.PASSPORT, DocumentType.DRIVERS_LICENSE, DocumentType.NATIONAL_ID].includes(d.documentType),
    );
    const expiryDates = identityDocs
      .filter(d => d.expiryDate)
      .map(d => new Date(d.expiryDate));
    const earliestExpiry = expiryDates.length > 0
      ? new Date(Math.min(...expiryDates.map(d => d.getTime())))
      : null;

    return {
      verified: level !== 'NONE',
      level,
      expiresAt: earliestExpiry ? earliestExpiry.toISOString() : null,
    };
  }

  async findVerifications(
    query: {
      tenantId?: string;
      status?: VerificationStatus;
      playerId?: string;
      documentType?: DocumentType;
      page?: number;
      limit?: number;
    },
  ) {
    const qb = this.kycRepo.createQueryBuilder('doc');

    if (query.tenantId) {
      qb.andWhere('doc.tenant_id = :tenantId', { tenantId: query.tenantId });
    }
    if (query.status) {
      qb.andWhere('doc.status = :status', { status: query.status });
    }
    if (query.playerId) {
      qb.andWhere('doc.player_id = :playerId', { playerId: query.playerId });
    }
    if (query.documentType) {
      qb.andWhere('doc.document_type = :documentType', { documentType: query.documentType });
    }

    qb.orderBy('doc.created_at', 'DESC');

    const page = query.page && query.page >= 1 ? query.page : 1;
    const limit = query.limit && query.limit >= 1 ? query.limit : 20;
    const offset = (page - 1) * limit;

    qb.skip(offset).take(limit);

    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateStatus(
    id: string,
    status: 'APPROVED' | 'REJECTED',
    reviewedBy: string,
    reason?: string,
    notes?: string,
  ): Promise<KycDocument> {
    const doc = await this.kycRepo.findOne({ where: { id } });
    if (!doc) {
      throw new NotFoundException(`KYC document ${id} not found`);
    }

    doc.status = status === 'APPROVED' ? VerificationStatus.APPROVED : VerificationStatus.REJECTED;
    doc.reviewedBy = reviewedBy;
    doc.verifiedBy = reviewedBy;
    doc.reviewedAt = new Date();
    doc.verifiedAt = new Date();
    if (reason) doc.rejectionReason = reason;
    if (notes) doc.notes = notes;

    const saved = await this.kycRepo.save(doc);

    // Update player kycVerified flag if all required docs are approved
    if (status === 'APPROVED') {
      const playerDocs = await this.kycRepo.find({ where: { playerId: doc.playerId } });
      const allApproved = playerDocs.every(d => d.status === VerificationStatus.APPROVED);
      const hasIdentity = playerDocs.some(d =>
        d.status === VerificationStatus.APPROVED &&
        [DocumentType.PASSPORT, DocumentType.DRIVERS_LICENSE, DocumentType.NATIONAL_ID].includes(d.documentType),
      );
      if (hasIdentity) {
        await this.playerRepo.update(doc.playerId, { kycVerified: true });
      }
    }

    return saved;
  }

  async initialize(data: {
    playerId: string;
    tenantId: string;
    documentType: DocumentType;
    documentUrl?: string;
    documentNumber?: string;
    expiryDate?: string;
    notes?: string;
  }): Promise<KycDocument> {
    // Look up player info for denormalized fields
    const player = await this.playerRepo.findOne({ where: { id: data.playerId } });

    const doc = new KycDocument();
    doc.playerId = data.playerId;
    doc.tenantId = data.tenantId;
    if (player?.username) doc.playerUsername = player.username;
    if (player?.email) doc.playerEmail = player.email;
    doc.documentType = data.documentType;
    if (data.documentUrl) doc.documentUrl = data.documentUrl;
    if (data.documentNumber) doc.documentNumber = data.documentNumber;
    if (data.expiryDate) doc.expiryDate = new Date(data.expiryDate);
    if (data.notes) doc.notes = data.notes;
    doc.status = VerificationStatus.PENDING;
    doc.submittedAt = new Date();

    return this.kycRepo.save(doc);
  }

  // Legacy methods kept for backward compatibility
  async findPending(query: { limit?: number; offset?: number } = {}, tenantId?: string) {
    const where: any = { status: VerificationStatus.PENDING };
    if (tenantId) where.tenantId = tenantId;

    const [data, total] = await this.kycRepo.findAndCount({
      where,
      order: { createdAt: 'ASC' },
      skip: query.offset || 0,
      take: query.limit || 100,
      relations: ['player'],
    });

    return { data, total, limit: query.limit || 100, offset: query.offset || 0 };
  }

  async uploadDocument(data: {
    playerId: string;
    documentType: DocumentType;
    fileUrl: string;
    fileName: string;
    mimeType: string;
    documentNumber?: string;
    expiryDate?: Date;
    tenantId?: string;
  }): Promise<KycDocument> {
    const doc = this.kycRepo.create({
      ...data,
      submittedAt: new Date(),
    });
    return this.kycRepo.save(doc);
  }

  async verify(id: string, verifiedBy: string, tenantId?: string): Promise<KycDocument> {
    const where: any = { id };
    if (tenantId) where.tenantId = tenantId;
    await this.kycRepo.update(where, {
      status: VerificationStatus.APPROVED,
      verifiedBy,
      reviewedBy: verifiedBy,
      verifiedAt: new Date(),
      reviewedAt: new Date(),
    });

    const doc = await this.kycRepo.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  async reject(id: string, reason: string, verifiedBy: string, tenantId?: string): Promise<KycDocument> {
    const where: any = { id };
    if (tenantId) where.tenantId = tenantId;
    await this.kycRepo.update(where, {
      status: VerificationStatus.REJECTED,
      rejectionReason: reason,
      verifiedBy,
      reviewedBy: verifiedBy,
      verifiedAt: new Date(),
      reviewedAt: new Date(),
    });

    const doc = await this.kycRepo.findOne({ where: { id } });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }
}
