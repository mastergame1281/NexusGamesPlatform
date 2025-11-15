import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KycDocument, DocumentType, VerificationStatus } from './entities/kyc-document.entity';

@Injectable()
export class KycService {
  constructor(
    @InjectRepository(KycDocument)
    private kycRepo: Repository<KycDocument>,
  ) {}

  async uploadDocument(data: {
    playerId: string;
    documentType: DocumentType;
    fileUrl: string;
    fileName: string;
    mimeType: string;
    documentNumber?: string;
    expiryDate?: Date;
  }): Promise<KycDocument> {
    const doc = this.kycRepo.create(data);
    return this.kycRepo.save(doc);
  }

  async findByPlayer(playerId: string): Promise<KycDocument[]> {
    return this.kycRepo.find({ where: { playerId } });
  }

  async verify(id: string, verifiedBy: string): Promise<KycDocument> {
    await this.kycRepo.update(id, {
      status: VerificationStatus.APPROVED,
      verifiedBy,
      verifiedAt: new Date(),
    });

    const doc = await this.kycRepo.findOne({ where: { id } });
    if (!doc) throw new Error('Document not found');
    return doc;
  }

  async reject(id: string, reason: string, verifiedBy: string): Promise<KycDocument> {
    await this.kycRepo.update(id, {
      status: VerificationStatus.REJECTED,
      rejectionReason: reason,
      verifiedBy,
      verifiedAt: new Date(),
    });

    const doc = await this.kycRepo.findOne({ where: { id } });
    if (!doc) throw new Error('Document not found');
    return doc;
  }
}
