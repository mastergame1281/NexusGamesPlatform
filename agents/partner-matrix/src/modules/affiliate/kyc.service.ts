import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { KycDocumentType } from './dto/upload-kyc.dto';
import * as path from 'path';
import * as fs from 'fs';
import { nanoid } from 'nanoid';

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

// Allowed MIME types for KYC document uploads
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'application/pdf',
];

// Maximum file size: 10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);
  private readonly uploadDir: string;
  private uploadDirVerified = false;

  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
    private configService: ConfigService,
  ) {
    // Configure upload directory from env or use default /tmp for container compatibility
    this.uploadDir = this.configService.get<string>('KYC_UPLOAD_DIR') || '/tmp/uploads/kyc';
  }

  /**
   * Ensure upload directory exists - called lazily when needed
   */
  private ensureUploadDir(): void {
    if (this.uploadDirVerified) return;
    try {
      if (!fs.existsSync(this.uploadDir)) {
        fs.mkdirSync(this.uploadDir, { recursive: true });
      }
      this.uploadDirVerified = true;
    } catch (error) {
      this.logger.warn(`Could not create upload directory ${this.uploadDir}: ${error.message}`);
    }
  }

  /**
   * Upload a KYC document for an affiliate
   * Validates file type and size, stores file, and updates affiliate metadata
   */
  async uploadDocument(
    tenantId: string,
    affiliateId: string,
    file: Express.Multer.File,
    documentType: KycDocumentType,
  ) {
    // Validate affiliate exists and belongs to tenant
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }

    // Validate file
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(
        `Invalid file type. Allowed types: ${ALLOWED_MIME_TYPES.join(', ')}`,
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException(
        `File size exceeds maximum allowed size of ${MAX_FILE_SIZE / (1024 * 1024)}MB`,
      );
    }

    // Ensure upload directory exists before writing
    this.ensureUploadDir();

    // Generate unique filename to prevent collisions
    const fileId = nanoid(16);
    const fileExt = path.extname(file.originalname);
    const safeFilename = `${tenantId}_${affiliateId}_${documentType}_${fileId}${fileExt}`;
    const filePath = path.join(this.uploadDir, safeFilename);

    // Write file to disk
    await fs.promises.writeFile(filePath, file.buffer);

    // Build document record
    const documentRecord = {
      id: fileId,
      type: documentType,
      filename: file.originalname,
      storedFilename: safeFilename,
      mimeType: file.mimetype,
      size: file.size,
      url: `/kyc/documents/${safeFilename}`,
      status: 'pending' as const,
      uploadedAt: new Date(),
    };

    // Update affiliate metadata with new document
    const metadata = (affiliate.metadata as Record<string, any>) || {};
    const kycData = metadata.kycData || { documents: [] };

    // Check if document of same type already exists and update or add
    const existingIndex = kycData.documents.findIndex(
      (doc: any) => doc.type === documentType,
    );

    if (existingIndex >= 0) {
      // Remove old file if exists
      const oldDoc = kycData.documents[existingIndex];
      if (oldDoc.storedFilename) {
        const oldPath = path.join(this.uploadDir, oldDoc.storedFilename);
        if (fs.existsSync(oldPath)) {
          await fs.promises.unlink(oldPath);
        }
      }
      kycData.documents[existingIndex] = documentRecord;
    } else {
      kycData.documents.push(documentRecord);
    }

    metadata.kycData = kycData;

    // Update affiliate with new KYC data
    await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: {
        metadata,
        kycStatus: affiliate.kycStatus === 'NOT_STARTED' ? 'IN_PROGRESS' : affiliate.kycStatus,
      },
    });

    // Emit event for processing
    await this.eventEmitter.emitAsync('kyc.document.uploaded', {
      tenantId,
      affiliateId,
      documentType,
      documentId: fileId,
    });

    return {
      id: documentRecord.id,
      documentType: documentRecord.type,
      url: documentRecord.url,
      filename: documentRecord.filename,
      size: documentRecord.size,
      mimeType: documentRecord.mimeType,
      status: documentRecord.status,
      uploadedAt: documentRecord.uploadedAt,
    };
  }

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
