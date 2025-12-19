import { Injectable, Logger, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  KycVerification,
  KycVerificationType,
  KycVerificationStatus,
  KycLevel,
} from '../entities/kyc-verification.entity';
import { KycDocument, DocumentType, DocumentStatus } from '../entities/kyc-document.entity';
import { IKycProvider } from '../interfaces/kyc-provider.interface';
import { AuditService } from '../../audit/audit.service';

/**
 * KYC Service
 * Handles KYC verification processes with multi-provider support
 */
@Injectable()
export class KycService {
  private readonly logger = new Logger(KycService.name);

  constructor(
    @InjectRepository(KycVerification)
    private verificationRepository: Repository<KycVerification>,
    @InjectRepository(KycDocument)
    private documentRepository: Repository<KycDocument>,
    @Inject('KYC_PROVIDER')
    private kycProvider: IKycProvider,
    private configService: ConfigService,
    private auditService: AuditService,
  ) {}

  /**
   * Initiate KYC verification
   */
  async initiateVerification(
    playerId: string,
    tenantId: string,
    verificationType: KycVerificationType,
    callbackUrl?: string,
    successUrl?: string,
    errorUrl?: string,
    metadata?: Record<string, any>,
    initiatedFromIp?: string,
    userAgent?: string,
  ): Promise<KycVerification> {
    this.logger.log(`Initiating ${verificationType} verification for player ${playerId}`);

    // Check for existing pending verifications
    const existingVerification = await this.verificationRepository.findOne({
      where: {
        playerId,
        tenantId,
        verificationType,
        status: KycVerificationStatus.PENDING,
      },
    });

    if (existingVerification) {
      this.logger.warn(`Player ${playerId} already has pending ${verificationType} verification`);
      return existingVerification;
    }

    // Initiate with provider
    const providerResponse = await this.kycProvider.initiateVerification({
      playerId,
      tenantId,
      verificationType,
      callbackUrl,
      successUrl,
      errorUrl,
      metadata,
    });

    if (!providerResponse.success) {
      throw new BadRequestException(`Failed to initiate verification: ${providerResponse.error}`);
    }

    // Create verification record
    const verification = this.verificationRepository.create({
      playerId,
      tenantId,
      verificationType,
      status: providerResponse.status,
      level: this.getKycLevelForType(verificationType),
      provider: this.kycProvider.providerName,
      providerVerificationId: providerResponse.verificationId,
      providerTransactionId: providerResponse.transactionId,
      providerResponse: providerResponse.data,
      initiatedFromIp,
      userAgent,
      metadata,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    });

    await this.verificationRepository.save(verification);

    // Audit log
    await this.auditService.logEvent({
      eventType: 'KYC_VERIFICATION_INITIATED',
      userId: playerId,
      tenantId,
      ip: initiatedFromIp,
      userAgent,
      metadata: {
        verificationId: verification.id,
        verificationType,
        provider: this.kycProvider.providerName,
      },
      timestamp: new Date(),
    });

    this.logger.log(`Verification ${verification.id} initiated successfully`);
    return verification;
  }

  /**
   * Submit document for verification
   */
  async submitDocument(
    playerId: string,
    tenantId: string,
    verificationId: string,
    documentType: DocumentType,
    fileData?: {
      fileName: string;
      mimeType: string;
      size: number;
      url?: string;
      base64?: string;
    },
    metadata?: Record<string, any>,
  ): Promise<KycDocument> {
    this.logger.log(`Submitting ${documentType} for verification ${verificationId}`);

    // Verify ownership and tenant
    const verification = await this.verificationRepository.findOne({
      where: { id: verificationId, playerId, tenantId },
    });

    if (!verification) {
      throw new NotFoundException('Verification not found');
    }

    if (verification.status === KycVerificationStatus.APPROVED) {
      throw new BadRequestException('Verification already approved');
    }

    if (verification.status === KycVerificationStatus.EXPIRED) {
      throw new BadRequestException('Verification expired');
    }

    // Submit to provider
    const providerResponse = await this.kycProvider.submitDocument({
      verificationId: verification.providerVerificationId,
      playerId,
      tenantId,
      documentType,
      fileData,
      metadata,
    });

    if (!providerResponse.success) {
      throw new BadRequestException(`Failed to submit document: ${providerResponse.error}`);
    }

    // Create document record (NO ACTUAL DOCUMENT STORAGE)
    const document = this.documentRepository.create({
      playerId,
      tenantId,
      verificationId,
      documentType,
      status: DocumentStatus.PENDING_VERIFICATION,
      provider: this.kycProvider.providerName,
      providerDocumentId: providerResponse.documentId,
      fileName: fileData?.fileName,
      mimeType: fileData?.mimeType,
      fileSize: fileData?.size,
      extractedData: providerResponse.extractedData,
      verificationResults: providerResponse.verificationResults,
      metadata,
    });

    await this.documentRepository.save(document);

    // Update verification status
    verification.status = KycVerificationStatus.SUBMITTED;
    verification.submittedAt = new Date();
    await this.verificationRepository.save(verification);

    // Audit log
    await this.auditService.logEvent({
      eventType: 'KYC_DOCUMENT_SUBMITTED',
      userId: playerId,
      tenantId,
      metadata: {
        verificationId,
        documentId: document.id,
        documentType,
      },
      timestamp: new Date(),
    });

    this.logger.log(`Document ${document.id} submitted successfully`);
    return document;
  }

  /**
   * Get verification status
   */
  async getVerificationStatus(
    playerId: string,
    tenantId: string,
    verificationId?: string,
  ): Promise<KycVerification | KycVerification[]> {
    if (verificationId) {
      const verification = await this.verificationRepository.findOne({
        where: { id: verificationId, playerId, tenantId },
      });

      if (!verification) {
        throw new NotFoundException('Verification not found');
      }

      // Fetch latest status from provider if still pending
      if (
        verification.status === KycVerificationStatus.SUBMITTED ||
        verification.status === KycVerificationStatus.IN_PROGRESS
      ) {
        await this.updateFromProvider(verification);
      }

      return verification;
    }

    // Return all verifications for player
    return this.verificationRepository.find({
      where: { playerId, tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Update verification status (webhook handler)
   */
  async updateStatus(
    verificationId: string,
    status: KycVerificationStatus,
    providerResponse?: Record<string, any>,
    riskScore?: number,
    rejectionReason?: string,
    reviewedBy?: string,
    reviewNotes?: string,
  ): Promise<KycVerification> {
    const verification = await this.verificationRepository.findOne({
      where: { id: verificationId },
    });

    if (!verification) {
      throw new NotFoundException('Verification not found');
    }

    const oldStatus = verification.status;

    verification.status = status;
    verification.providerResponse = providerResponse || verification.providerResponse;
    verification.riskScore = riskScore ?? verification.riskScore;
    verification.rejectionReason = rejectionReason;
    verification.reviewedBy = reviewedBy;
    verification.reviewedAt = reviewedBy ? new Date() : null;
    verification.reviewNotes = reviewNotes;

    if (status === KycVerificationStatus.APPROVED || status === KycVerificationStatus.REJECTED) {
      verification.completedAt = new Date();
    }

    await this.verificationRepository.save(verification);

    // Update associated documents
    if (status === KycVerificationStatus.APPROVED) {
      await this.documentRepository.update(
        { verificationId },
        { status: DocumentStatus.VERIFIED, verifiedAt: new Date() },
      );
    } else if (status === KycVerificationStatus.REJECTED) {
      await this.documentRepository.update(
        { verificationId },
        { status: DocumentStatus.REJECTED, rejectionReason },
      );
    }

    // Audit log
    await this.auditService.logEvent({
      eventType: 'KYC_VERIFICATION_STATUS_UPDATED',
      userId: verification.playerId,
      tenantId: verification.tenantId,
      metadata: {
        verificationId,
        oldStatus,
        newStatus: status,
        riskScore,
        reviewedBy,
      },
      timestamp: new Date(),
    });

    this.logger.log(`Verification ${verificationId} status updated: ${oldStatus} -> ${status}`);
    return verification;
  }

  /**
   * Check if player meets KYC level requirement
   */
  async isVerified(playerId: string, tenantId: string, requiredLevel: KycLevel): Promise<boolean> {
    const levelHierarchy = {
      LEVEL_0: 0,
      LEVEL_1: 1,
      LEVEL_2: 2,
      LEVEL_3: 3,
    };

    const requiredLevelValue = levelHierarchy[requiredLevel];

    // Get all approved verifications
    const approvedVerifications = await this.verificationRepository.find({
      where: {
        playerId,
        tenantId,
        status: KycVerificationStatus.APPROVED,
      },
    });

    if (approvedVerifications.length === 0) {
      return requiredLevel === KycLevel.LEVEL_0;
    }

    // Find highest verified level
    let currentLevelValue = 0;
    for (const verification of approvedVerifications) {
      if (verification.level) {
        const levelValue = levelHierarchy[verification.level];
        if (levelValue > currentLevelValue) {
          currentLevelValue = levelValue;
        }
      }
    }

    return currentLevelValue >= requiredLevelValue;
  }

  /**
   * Get current KYC level for player
   */
  async getCurrentLevel(playerId: string, tenantId: string): Promise<KycLevel> {
    const levelHierarchy = {
      LEVEL_0: 0,
      LEVEL_1: 1,
      LEVEL_2: 2,
      LEVEL_3: 3,
    };

    const approvedVerifications = await this.verificationRepository.find({
      where: {
        playerId,
        tenantId,
        status: KycVerificationStatus.APPROVED,
      },
    });

    let currentLevelValue = 0;
    for (const verification of approvedVerifications) {
      if (verification.level) {
        const levelValue = levelHierarchy[verification.level];
        if (levelValue > currentLevelValue) {
          currentLevelValue = levelValue;
        }
      }
    }

    return Object.keys(levelHierarchy).find(
      (key) => levelHierarchy[key] === currentLevelValue,
    ) as KycLevel || KycLevel.LEVEL_0;
  }

  /**
   * Perform PEP screening
   */
  async performPepScreening(
    playerId: string,
    tenantId: string,
    playerData: {
      firstName: string;
      lastName: string;
      dateOfBirth?: Date;
      country?: string;
    },
  ) {
    if (!this.kycProvider.performPepScreening) {
      throw new BadRequestException('PEP screening not supported by provider');
    }

    this.logger.log(`Performing PEP screening for player ${playerId}`);

    const result = await this.kycProvider.performPepScreening(playerId, playerData);

    // Create verification record
    const verification = this.verificationRepository.create({
      playerId,
      tenantId,
      verificationType: KycVerificationType.PEP_SCREENING,
      status: result.isPep ? KycVerificationStatus.REJECTED : KycVerificationStatus.APPROVED,
      level: KycLevel.LEVEL_2,
      provider: this.kycProvider.providerName,
      providerResponse: result,
      completedAt: new Date(),
      riskScore: result.isPep ? 80 : 10,
      rejectionReason: result.isPep ? `PEP match found: ${result.pepCategory}` : null,
    });

    await this.verificationRepository.save(verification);

    // Audit log
    await this.auditService.logEvent({
      eventType: 'KYC_PEP_SCREENING',
      userId: playerId,
      tenantId,
      metadata: {
        verificationId: verification.id,
        isPep: result.isPep,
        matchCount: result.matches?.length || 0,
      },
      timestamp: new Date(),
    });

    return result;
  }

  /**
   * Perform sanctions screening
   */
  async performSanctionsScreening(
    playerId: string,
    tenantId: string,
    playerData: {
      firstName: string;
      lastName: string;
      dateOfBirth?: Date;
      country?: string;
    },
  ) {
    if (!this.kycProvider.performSanctionsScreening) {
      throw new BadRequestException('Sanctions screening not supported by provider');
    }

    this.logger.log(`Performing sanctions screening for player ${playerId}`);

    const result = await this.kycProvider.performSanctionsScreening(playerId, playerData);

    // Create verification record
    const verification = this.verificationRepository.create({
      playerId,
      tenantId,
      verificationType: KycVerificationType.SANCTIONS_SCREENING,
      status: result.isSanctioned ? KycVerificationStatus.REJECTED : KycVerificationStatus.APPROVED,
      level: KycLevel.LEVEL_2,
      provider: this.kycProvider.providerName,
      providerResponse: result,
      completedAt: new Date(),
      riskScore: result.isSanctioned ? 100 : 10,
      rejectionReason: result.isSanctioned
        ? `Sanctions match found: ${result.sanctionLists?.join(', ')}`
        : null,
    });

    await this.verificationRepository.save(verification);

    // Audit log
    await this.auditService.logEvent({
      eventType: 'KYC_SANCTIONS_SCREENING',
      userId: playerId,
      tenantId,
      metadata: {
        verificationId: verification.id,
        isSanctioned: result.isSanctioned,
        matchCount: result.matches?.length || 0,
        sanctionLists: result.sanctionLists,
      },
      timestamp: new Date(),
    });

    return result;
  }

  /**
   * Get player documents
   */
  async getPlayerDocuments(playerId: string, tenantId: string): Promise<KycDocument[]> {
    return this.documentRepository.find({
      where: { playerId, tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Update verification from provider (fetch latest status)
   */
  private async updateFromProvider(verification: KycVerification): Promise<void> {
    try {
      const providerStatus = await this.kycProvider.getVerificationStatus(
        verification.providerVerificationId,
      );

      if (providerStatus.status !== verification.status) {
        verification.status = providerStatus.status;
        verification.riskScore = providerStatus.riskScore;
        verification.providerResponse = {
          ...verification.providerResponse,
          ...providerStatus.data,
        };

        if (
          providerStatus.status === KycVerificationStatus.APPROVED ||
          providerStatus.status === KycVerificationStatus.REJECTED
        ) {
          verification.completedAt = providerStatus.completedAt || new Date();
        }

        await this.verificationRepository.save(verification);
      }
    } catch (error) {
      this.logger.error(`Failed to update verification from provider: ${error.message}`, error.stack);
    }
  }

  /**
   * Get KYC level for verification type
   */
  private getKycLevelForType(verificationType: KycVerificationType): KycLevel {
    const levelMap = {
      [KycVerificationType.EMAIL]: KycLevel.LEVEL_1,
      [KycVerificationType.PHONE]: KycLevel.LEVEL_1,
      [KycVerificationType.IDENTITY]: KycLevel.LEVEL_2,
      [KycVerificationType.ADDRESS]: KycLevel.LEVEL_2,
      [KycVerificationType.PEP_SCREENING]: KycLevel.LEVEL_2,
      [KycVerificationType.SANCTIONS_SCREENING]: KycLevel.LEVEL_2,
      [KycVerificationType.ENHANCED_DUE_DILIGENCE]: KycLevel.LEVEL_3,
    };

    return levelMap[verificationType] || KycLevel.LEVEL_1;
  }
}
