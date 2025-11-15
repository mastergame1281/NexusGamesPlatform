import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface KycDocument {
  type: string;
  url: string;
  uploadedAt: Date;
  status: 'pending' | 'approved' | 'rejected';
}

export interface KycData {
  documents: KycDocument[];
  personalInfo?: {
    fullName: string;
    dateOfBirth: string;
    nationality: string;
    address: string;
  };
  companyInfo?: {
    registrationNumber: string;
    taxId: string;
    incorporationDate: string;
    registeredAddress: string;
  };
  bankingInfo?: {
    bankName: string;
    accountNumber: string;
    swiftCode: string;
    iban?: string;
  };
}

@Injectable()
export class KycService {
  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  async submitKyc(affiliateId: string, kycData: KycData) {
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
    });

    if (!affiliate) {
      throw new BadRequestException('Affiliate not found');
    }

    // Update KYC status and store data
    const updated = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        kycStatus: 'SUBMITTED',
        metadata: {
          ...(affiliate.metadata as any || {}),
          kycData,
          submittedAt: new Date(),
        } as any,
      },
    });

    // Emit event for review
    await this.eventEmitter.emitAsync('kyc.submitted', {
      affiliateId,
      kycData,
    });

    return updated;
  }

  async approveKyc(affiliateId: string, reviewerId: string, notes?: string) {
    const updated = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        kycStatus: 'APPROVED',
        metadata: {
          kycApproval: {
            approvedBy: reviewerId,
            approvedAt: new Date(),
            notes,
          },
        },
      },
    });

    await this.eventEmitter.emitAsync('kyc.approved', {
      affiliateId,
      reviewerId,
    });

    return updated;
  }

  async rejectKyc(affiliateId: string, reviewerId: string, reason: string) {
    const updated = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        kycStatus: 'REJECTED',
        metadata: {
          kycRejection: {
            rejectedBy: reviewerId,
            rejectedAt: new Date(),
            reason,
          },
        },
      },
    });

    await this.eventEmitter.emitAsync('kyc.rejected', {
      affiliateId,
      reviewerId,
      reason,
    });

    return updated;
  }

  async requestAdditionalDocuments(
    affiliateId: string,
    documents: string[],
    message: string,
  ) {
    const affiliate = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        kycStatus: 'ADDITIONAL_INFO_REQUIRED',
        metadata: {
          additionalDocumentsRequest: {
            documents,
            message,
            requestedAt: new Date(),
          },
        },
      },
    });

    await this.eventEmitter.emitAsync('kyc.additional_documents_requested', {
      affiliateId,
      documents,
      message,
    });

    return affiliate;
  }

  async getKycStatus(affiliateId: string) {
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
      select: {
        id: true,
        kycStatus: true,
        metadata: true,
      },
    });

    if (!affiliate) {
      throw new BadRequestException('Affiliate not found');
    }

    return {
      status: affiliate.kycStatus,
      data: (affiliate.metadata as any)?.kycData,
      history: {
        submitted: (affiliate.metadata as any)?.submittedAt,
        approved: (affiliate.metadata as any)?.kycApproval,
        rejected: (affiliate.metadata as any)?.kycRejection,
      },
    };
  }
}
