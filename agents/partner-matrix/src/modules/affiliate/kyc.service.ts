import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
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

  /**
   * Submit KYC documents for an affiliate within a tenant
   * Uses double-key lookup for tenant isolation
   */
  async submitKyc(tenantId: string, affiliateId: string, kycData: KycData) {
    // Double-key lookup for tenant isolation
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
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

    // Emit event for review with tenantId
    await this.eventEmitter.emitAsync('kyc.submitted', {
      tenantId,
      affiliateId,
      kycData,
    });

    return updated;
  }

  /**
   * Approve KYC for an affiliate within a tenant
   */
  async approveKyc(tenantId: string, affiliateId: string, reviewerId: string, notes?: string) {
    // Double-key lookup for tenant isolation
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new BadRequestException('Affiliate not found');
    }

    const updated = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        kycStatus: 'APPROVED',
        metadata: {
          ...(affiliate.metadata as any || {}),
          kycApproval: {
            approvedBy: reviewerId,
            approvedAt: new Date(),
            notes,
          },
        },
      },
    });

    await this.eventEmitter.emitAsync('kyc.approved', {
      tenantId,
      affiliateId,
      reviewerId,
    });

    return updated;
  }

  /**
   * Reject KYC for an affiliate within a tenant
   */
  async rejectKyc(tenantId: string, affiliateId: string, reviewerId: string, reason: string) {
    // Double-key lookup for tenant isolation
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new BadRequestException('Affiliate not found');
    }

    const updated = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        kycStatus: 'REJECTED',
        metadata: {
          ...(affiliate.metadata as any || {}),
          kycRejection: {
            rejectedBy: reviewerId,
            rejectedAt: new Date(),
            reason,
          },
        },
      },
    });

    await this.eventEmitter.emitAsync('kyc.rejected', {
      tenantId,
      affiliateId,
      reviewerId,
      reason,
    });

    return updated;
  }

  /**
   * Request additional documents from an affiliate within a tenant
   */
  async requestAdditionalDocuments(
    tenantId: string,
    affiliateId: string,
    documents: string[],
    message: string,
  ) {
    // Double-key lookup for tenant isolation
    const existing = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!existing) {
      throw new BadRequestException('Affiliate not found');
    }

    const affiliate = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        kycStatus: 'ADDITIONAL_INFO_REQUIRED',
        metadata: {
          ...(existing.metadata as any || {}),
          additionalDocumentsRequest: {
            documents,
            message,
            requestedAt: new Date(),
          },
        },
      },
    });

    await this.eventEmitter.emitAsync('kyc.additional_documents_requested', {
      tenantId,
      affiliateId,
      documents,
      message,
    });

    return affiliate;
  }

  /**
   * Get KYC status for an affiliate within a tenant
   */
  async getKycStatus(tenantId: string, affiliateId: string) {
    // Double-key lookup for tenant isolation
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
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

  /**
   * Submit address verification for an affiliate within a tenant
   */
  async submitAddressVerification(tenantId: string, affiliateId: string, data: {
    documentType: string;
    address: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  }) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    const metadata = affiliate.metadata as Record<string, any> || {};
    metadata.addressVerification = {
      status: 'pending',
      documentType: data.documentType,
      address: data.address,
      city: data.city,
      state: data.state,
      country: data.country,
      postalCode: data.postalCode,
      submittedAt: new Date(),
    };

    await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: { metadata },
    });

    return { status: 'pending', submittedAt: new Date(), message: 'Address verification submitted successfully' };
  }

  /**
   * Get address verification status for an affiliate within a tenant
   */
  async getAddressVerificationStatus(tenantId: string, affiliateId: string) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    const metadata = affiliate.metadata as Record<string, any> || {};
    return metadata.addressVerification || { status: 'not_started' };
  }
}
