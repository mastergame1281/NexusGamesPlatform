import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  KycVerification,
  KycStatus,
  KycLevel,
  KycDocument,
  DocumentType,
  DocumentStatus,
} from './entities/kyc-verification.entity';
import { KycProvider, VerificationResult } from './providers/provider.interface';
import { MockKycProvider } from './providers/mock-kyc.provider';
import { AuditService } from '../audit/audit.service';
import { ComplianceAuditAction } from '../audit/entities/audit-log.entity';
import { getJurisdictionConfig } from '../config/jurisdictions';
import { KycFiltersDto } from './dto/kyc.dto';

@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);
  private readonly providers: Map<string, KycProvider> = new Map();
  private readonly defaultProvider: string;

  constructor(
    @InjectRepository(KycVerification)
    private readonly kycRepo: Repository<KycVerification>,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly mockProvider: MockKycProvider,
  ) {
    // Register providers
    this.providers.set('mock', mockProvider);
    // Additional providers would be registered here (jumio, onfido, etc.)

    this.defaultProvider = this.configService.get('KYC_PROVIDER', 'mock');
  }

  /**
   * Initialize KYC verification for a player
   */
  async initializeVerification(
    tenantId: string,
    playerId: string,
    playerData: {
      firstName: string;
      lastName: string;
      email?: string;
      dateOfBirth?: Date;
      nationality?: string;
      address?: {
        street?: string;
        city?: string;
        postcode?: string;
        country?: string;
      };
    },
    options?: {
      jurisdiction?: string;
      level?: KycLevel;
      callbackUrl?: string;
      provider?: string;
    },
  ): Promise<KycVerification> {
    this.logger.log(`Initializing KYC for player ${playerId}`);

    // Check for existing pending verification
    const existing = await this.kycRepo.findOne({
      where: {
        tenantId,
        playerId,
        status: KycStatus.PENDING,
      },
    });

    if (existing) {
      throw new BadRequestException('Player already has a pending KYC verification');
    }

    const providerName = options?.provider || this.defaultProvider;
    const provider = this.providers.get(providerName);

    if (!provider) {
      throw new BadRequestException(`KYC provider '${providerName}' not available`);
    }

    // Get jurisdiction config for deadlines
    const jurisdiction = options?.jurisdiction || 'DEFAULT';
    const config = getJurisdictionConfig(jurisdiction);
    const deadline = new Date();
    deadline.setHours(deadline.getHours() + config.kyc.verificationDeadlineHours);

    // Initialize with provider
    const providerResult = await provider.initializeVerification(
      playerId,
      playerData,
      {
        jurisdiction,
        level: options?.level,
        callbackUrl: options?.callbackUrl,
      },
    );

    // Create verification record
    const verification = this.kycRepo.create({
      tenantId,
      playerId,
      status: KycStatus.PENDING,
      level: options?.level || KycLevel.STANDARD,
      provider: providerName,
      providerReferenceId: providerResult.referenceId,
      playerData: {
        firstName: playerData.firstName,
        lastName: playerData.lastName,
        email: playerData.email,
        dateOfBirth: playerData.dateOfBirth?.toISOString().split('T')[0],
        nationality: playerData.nationality,
        address: playerData.address,
      },
      jurisdiction,
      deadlineAt: deadline,
      metadata: {
        redirectUrl: providerResult.redirectUrl,
        sdkToken: providerResult.sdkToken,
      },
      auditTrail: [
        {
          action: 'VERIFICATION_INITIATED',
          performedBy: 'system',
          timestamp: new Date(),
          notes: `Provider: ${providerName}`,
        },
      ],
    });

    const saved = await this.kycRepo.save(verification);

    // Audit log
    await this.auditService.logKycEvent(
      tenantId,
      ComplianceAuditAction.KYC_VERIFICATION_STARTED,
      {
        playerId,
        verificationId: saved.id,
        description: `KYC verification initiated with ${providerName}`,
        metadata: {
          provider: providerName,
          level: options?.level || KycLevel.STANDARD,
          jurisdiction,
        },
      },
    );

    return saved;
  }

  /**
   * Upload document for verification
   */
  async uploadDocument(
    verificationId: string,
    playerId: string,
    document: {
      type: DocumentType;
      content: string; // Base64
      mimeType: string;
      fileName: string;
    },
  ): Promise<KycVerification> {
    const verification = await this.kycRepo.findOne({
      where: { id: verificationId, playerId },
    });

    if (!verification) {
      throw new NotFoundException('KYC verification not found');
    }

    if (verification.status === KycStatus.VERIFIED) {
      throw new BadRequestException('Verification already completed');
    }

    const provider = this.providers.get(verification.provider || this.defaultProvider);
    if (!provider) {
      throw new BadRequestException('KYC provider not available');
    }

    // Upload to provider
    const result = await provider.uploadDocument(
      verification.providerReferenceId!,
      {
        type: document.type,
        content: document.content,
        mimeType: document.mimeType,
        fileName: document.fileName,
      },
    );

    // Add document to verification
    const newDocument: KycDocument = {
      documentId: result.documentId,
      type: document.type,
      fileName: document.fileName,
      mimeType: document.mimeType,
      uploadedAt: new Date(),
      status: DocumentStatus.PROCESSING,
    };

    verification.documents = [...(verification.documents || []), newDocument];
    verification.status = KycStatus.IN_PROGRESS;

    verification.auditTrail = [
      ...(verification.auditTrail || []),
      {
        action: 'DOCUMENT_UPLOADED',
        performedBy: playerId,
        timestamp: new Date(),
        notes: `Document: ${document.type} - ${document.fileName}`,
      },
    ];

    const saved = await this.kycRepo.save(verification);

    // Audit log
    await this.auditService.logKycEvent(
      verification.tenantId,
      ComplianceAuditAction.KYC_DOCUMENT_UPLOADED,
      {
        playerId,
        verificationId,
        description: `Document uploaded: ${document.type}`,
        metadata: {
          documentType: document.type,
          fileName: document.fileName,
          documentId: result.documentId,
        },
      },
    );

    return saved;
  }

  /**
   * Get verification status from provider and update
   */
  async syncVerificationStatus(verificationId: string): Promise<KycVerification> {
    const verification = await this.kycRepo.findOneOrFail({
      where: { id: verificationId },
    });

    if (!verification.providerReferenceId) {
      return verification;
    }

    const provider = this.providers.get(verification.provider || this.defaultProvider);
    if (!provider) {
      return verification;
    }

    const providerStatus = await provider.getVerificationStatus(
      verification.providerReferenceId,
    );

    // Map provider status to our status
    let newStatus: KycStatus = verification.status;
    if (providerStatus.status === 'VERIFIED') {
      newStatus = KycStatus.VERIFIED;
    } else if (providerStatus.status === 'REJECTED') {
      newStatus = KycStatus.REJECTED;
    } else if (providerStatus.status === 'IN_PROGRESS') {
      newStatus = KycStatus.IN_PROGRESS;
    }

    // Update verification results
    verification.verificationResults = {
      identityVerified: providerStatus.identityVerified,
      ageVerified: providerStatus.ageVerified,
      addressVerified: providerStatus.addressVerified,
      riskScore: providerStatus.riskScore,
    };

    // Update document statuses
    if (providerStatus.documentResults) {
      for (const docResult of providerStatus.documentResults) {
        const doc = verification.documents?.find(
          (d) => d.documentId === docResult.documentId,
        );
        if (doc) {
          doc.status = docResult.status as DocumentStatus;
          doc.extractedData = docResult.extractedData;
          doc.rejectionReason = docResult.rejectionReason;
        }
      }
    }

    verification.providerResponse = providerStatus.rawResponse;

    if (newStatus !== verification.status) {
      verification.status = newStatus;
      if (newStatus === KycStatus.VERIFIED) {
        verification.verifiedAt = new Date();
        // Set expiry (typically 5 years)
        const expiry = new Date();
        expiry.setFullYear(expiry.getFullYear() + 5);
        verification.expiresAt = expiry;
      }
    }

    return this.kycRepo.save(verification);
  }

  /**
   * Handle webhook from KYC provider
   */
  async handleWebhook(
    provider: string,
    payload: any,
    signature?: string,
  ): Promise<KycVerification | null> {
    const kycProvider = this.providers.get(provider);
    if (!kycProvider) {
      this.logger.warn(`Unknown KYC provider: ${provider}`);
      return null;
    }

    // Verify signature
    if (signature && !kycProvider.verifyWebhookSignature(payload, signature)) {
      this.logger.warn(`Invalid webhook signature from ${provider}`);
      return null;
    }

    const webhookData = await kycProvider.handleWebhook(payload, signature);

    // Find verification by provider reference
    const verification = await this.kycRepo.findOne({
      where: {
        providerReferenceId: webhookData.referenceId,
        provider,
      },
    });

    if (!verification) {
      this.logger.warn(`Verification not found for webhook: ${webhookData.referenceId}`);
      return null;
    }

    // Update status based on webhook
    return this.syncVerificationStatus(verification.id);
  }

  /**
   * Manually review and update verification
   */
  async reviewVerification(
    verificationId: string,
    reviewerId: string,
    status: KycStatus,
    notes?: string,
    rejectionReason?: string,
  ): Promise<KycVerification> {
    const verification = await this.kycRepo.findOneOrFail({
      where: { id: verificationId },
    });

    const previousStatus = verification.status;

    verification.status = status;
    verification.reviewedBy = reviewerId;
    verification.reviewedAt = new Date();
    verification.reviewNotes = notes || null;
    verification.rejectionReason = rejectionReason || null;

    if (status === KycStatus.VERIFIED) {
      verification.verifiedAt = new Date();
      const expiry = new Date();
      expiry.setFullYear(expiry.getFullYear() + 5);
      verification.expiresAt = expiry;
    }

    verification.auditTrail = [
      ...(verification.auditTrail || []),
      {
        action: 'MANUAL_REVIEW',
        performedBy: reviewerId,
        timestamp: new Date(),
        previousStatus,
        newStatus: status,
        notes,
      },
    ];

    const saved = await this.kycRepo.save(verification);

    // Audit log
    await this.auditService.logKycEvent(
      verification.tenantId,
      status === KycStatus.VERIFIED
        ? ComplianceAuditAction.KYC_VERIFICATION_COMPLETED
        : ComplianceAuditAction.KYC_VERIFICATION_FAILED,
      {
        playerId: verification.playerId,
        verificationId,
        performedBy: reviewerId,
        description: `KYC ${status === KycStatus.VERIFIED ? 'approved' : 'rejected'}`,
        previousState: { status: previousStatus },
        newState: { status },
        metadata: { notes, rejectionReason },
      },
    );

    return saved;
  }

  /**
   * Get verification by ID
   */
  async getVerification(verificationId: string): Promise<KycVerification | null> {
    return this.kycRepo.findOne({ where: { id: verificationId } });
  }

  /**
   * Get player's latest verification
   */
  async getPlayerVerification(
    tenantId: string,
    playerId: string,
  ): Promise<KycVerification | null> {
    return this.kycRepo.findOne({
      where: { tenantId, playerId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Check if player is KYC verified
   */
  async isVerified(tenantId: string, playerId: string): Promise<boolean> {
    const verification = await this.getPlayerVerification(tenantId, playerId);
    if (!verification) return false;

    if (verification.status !== KycStatus.VERIFIED) return false;

    // Check expiry
    if (verification.expiresAt && new Date() > verification.expiresAt) {
      return false;
    }

    return true;
  }

  /**
   * Get verifications with filters
   */
  async getVerifications(
    tenantId: string,
    filters: KycFiltersDto,
  ): Promise<{
    data: KycVerification[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const { status, playerId, dateFrom, dateTo, page = 0, limit = 20 } = filters;

    const qb = this.kycRepo.createQueryBuilder('kyc')
      .where('kyc.tenantId = :tenantId', { tenantId });

    if (status) {
      qb.andWhere('kyc.status = :status', { status });
    }
    if (playerId) {
      qb.andWhere('kyc.playerId = :playerId', { playerId });
    }
    if (dateFrom) {
      qb.andWhere('kyc.createdAt >= :dateFrom', { dateFrom: new Date(dateFrom) });
    }
    if (dateTo) {
      qb.andWhere('kyc.createdAt <= :dateTo', { dateTo: new Date(dateTo) });
    }

    qb.orderBy('kyc.createdAt', 'DESC');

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
   * Get pending verifications approaching deadline
   */
  async getPendingNearDeadline(
    tenantId: string,
    hoursBeforeDeadline = 24,
  ): Promise<KycVerification[]> {
    const threshold = new Date();
    threshold.setHours(threshold.getHours() + hoursBeforeDeadline);

    return this.kycRepo
      .createQueryBuilder('kyc')
      .where('kyc.tenantId = :tenantId', { tenantId })
      .andWhere('kyc.status IN (:...statuses)', {
        statuses: [KycStatus.PENDING, KycStatus.IN_PROGRESS, KycStatus.DOCUMENTS_REQUIRED],
      })
      .andWhere('kyc.deadlineAt <= :threshold', { threshold })
      .orderBy('kyc.deadlineAt', 'ASC')
      .getMany();
  }
}
