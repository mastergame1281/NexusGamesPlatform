import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SOFVerification,
  SOFStatus,
  SOFSource,
  SOFDocument,
} from '../entities/sof-verification.entity';
import { AuditService } from '../../audit/audit.service';
import { ComplianceAuditAction } from '../../audit/entities/audit-log.entity';
import { getJurisdictionConfig, getSofThreshold } from '../../config/jurisdictions';

/**
 * Source of Funds Verification Service
 * EU AMLD and jurisdiction-specific SOF requirements
 */
@Injectable()
export class SourceOfFundsService {
  private readonly logger = new Logger(SourceOfFundsService.name);

  constructor(
    @InjectRepository(SOFVerification)
    private readonly sofRepo: Repository<SOFVerification>,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Check if SOF verification is required for a player
   */
  async checkSOFRequired(
    tenantId: string,
    playerId: string,
    jurisdiction: string,
    totalDeposits: number,
    currency: string,
  ): Promise<{
    required: boolean;
    threshold: number;
    thresholdCurrency: string;
    reason?: string;
  }> {
    const { amount: threshold, currency: thresholdCurrency } = getSofThreshold(jurisdiction);

    // Convert currency if needed (simplified - production would use exchange rates)
    let normalizedAmount = totalDeposits;
    if (currency !== thresholdCurrency) {
      // Basic conversion rates for demo purposes
      const rates: Record<string, number> = {
        GBP_EUR: 1.17,
        EUR_GBP: 0.85,
        USD_EUR: 0.92,
        EUR_USD: 1.09,
        GBP_USD: 1.27,
        USD_GBP: 0.79,
      };
      const key = `${currency}_${thresholdCurrency}`;
      if (rates[key]) {
        normalizedAmount = totalDeposits * rates[key];
      }
    }

    // Check if player already has active verified SOF
    const existingVerified = await this.getActiveVerification(tenantId, playerId);
    if (existingVerified?.status === SOFStatus.VERIFIED) {
      return {
        required: false,
        threshold,
        thresholdCurrency,
        reason: 'SOF already verified',
      };
    }

    // Check if already pending
    const existingPending = await this.getPendingVerification(tenantId, playerId);
    if (existingPending) {
      return {
        required: false,
        threshold,
        thresholdCurrency,
        reason: 'SOF verification already in progress',
      };
    }

    const required = normalizedAmount >= threshold;

    return {
      required,
      threshold,
      thresholdCurrency,
      reason: required
        ? `Total deposits (${normalizedAmount.toFixed(2)} ${thresholdCurrency}) exceed threshold`
        : undefined,
    };
  }

  /**
   * Request SOF verification for a player
   */
  async requestSOFVerification(
    tenantId: string,
    playerId: string,
    reason: string,
    triggerAmount: number,
    triggerCurrency: string,
    jurisdiction: string,
    requestedBy?: string,
  ): Promise<SOFVerification> {
    this.logger.log(`Requesting SOF verification for player ${playerId}`);

    const config = getJurisdictionConfig(jurisdiction);

    // Calculate deadline (typically 30 days)
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + 30);

    const verification = this.sofRepo.create({
      tenantId,
      playerId,
      status: SOFStatus.DOCUMENTS_REQUESTED,
      triggerReason: reason,
      triggerAmount,
      triggerCurrency,
      jurisdiction,
      requestedBy,
      requestedAt: new Date(),
      deadlineAt: deadline,
      auditTrail: [
        {
          action: 'SOF_VERIFICATION_REQUESTED',
          performedBy: requestedBy || 'system',
          timestamp: new Date(),
          notes: reason,
        },
      ],
    });

    const saved = await this.sofRepo.save(verification);

    // Audit log
    await this.auditService.log({
      tenantId,
      action: ComplianceAuditAction.SOF_VERIFICATION_REQUESTED,
      playerId,
      targetId: saved.id,
      targetType: 'sof_verification',
      description: reason,
      metadata: {
        triggerAmount,
        triggerCurrency,
        jurisdiction,
        deadline: deadline.toISOString(),
      },
    });

    return saved;
  }

  /**
   * Submit SOF declaration
   */
  async submitDeclaration(
    verificationId: string,
    playerId: string,
    declaration: {
      source: SOFSource;
      sourceDetails?: string;
      annualIncome?: number;
      incomeCurrency?: string;
      additionalInfo?: Record<string, any>;
    },
  ): Promise<SOFVerification> {
    const verification = await this.sofRepo.findOne({
      where: { id: verificationId, playerId },
    });

    if (!verification) {
      throw new NotFoundException('SOF verification not found');
    }

    verification.declaredSource = declaration.source;
    verification.declaredSourceDetails = declaration.sourceDetails || null;
    verification.declaredAnnualIncome = declaration.annualIncome || null;
    verification.declaredIncomeCurrency = declaration.incomeCurrency || null;
    verification.additionalInfo = declaration.additionalInfo || null;
    verification.status = SOFStatus.DOCUMENTS_SUBMITTED;

    verification.auditTrail = [
      ...(verification.auditTrail || []),
      {
        action: 'SOF_DECLARATION_SUBMITTED',
        performedBy: playerId,
        timestamp: new Date(),
        previousStatus: SOFStatus.DOCUMENTS_REQUESTED,
        newStatus: SOFStatus.DOCUMENTS_SUBMITTED,
      },
    ];

    const saved = await this.sofRepo.save(verification);

    await this.auditService.log({
      tenantId: verification.tenantId,
      action: ComplianceAuditAction.SOF_DOCUMENTATION_SUBMITTED,
      playerId,
      targetId: verificationId,
      targetType: 'sof_verification',
      description: `SOF declaration submitted: ${declaration.source}`,
      metadata: {
        source: declaration.source,
        annualIncome: declaration.annualIncome,
      },
    });

    return saved;
  }

  /**
   * Add document to SOF verification
   */
  async addDocument(
    verificationId: string,
    playerId: string,
    document: {
      documentId: string;
      documentType: string;
      fileName: string;
    },
  ): Promise<SOFVerification> {
    const verification = await this.sofRepo.findOne({
      where: { id: verificationId, playerId },
    });

    if (!verification) {
      throw new NotFoundException('SOF verification not found');
    }

    const newDocument: SOFDocument = {
      ...document,
      uploadedAt: new Date(),
      status: 'pending',
    };

    verification.documents = [...(verification.documents || []), newDocument];

    verification.auditTrail = [
      ...(verification.auditTrail || []),
      {
        action: 'SOF_DOCUMENT_UPLOADED',
        performedBy: playerId,
        timestamp: new Date(),
        notes: `Document: ${document.fileName}`,
      },
    ];

    return this.sofRepo.save(verification);
  }

  /**
   * Review SOF verification
   */
  async reviewSOF(
    verificationId: string,
    reviewerId: string,
    approved: boolean,
    notes?: string,
  ): Promise<SOFVerification> {
    const verification = await this.sofRepo.findOneOrFail({
      where: { id: verificationId },
    });

    const previousStatus = verification.status;
    const newStatus = approved ? SOFStatus.VERIFIED : SOFStatus.REJECTED;

    verification.status = newStatus;
    verification.reviewedBy = reviewerId;
    verification.reviewedAt = new Date();
    verification.reviewNotes = notes || null;

    if (approved) {
      verification.verifiedAt = new Date();
      // Set expiry (typically 12-24 months)
      const expiry = new Date();
      expiry.setFullYear(expiry.getFullYear() + 1);
      verification.expiresAt = expiry;
    }

    verification.auditTrail = [
      ...(verification.auditTrail || []),
      {
        action: approved ? 'SOF_VERIFICATION_APPROVED' : 'SOF_VERIFICATION_REJECTED',
        performedBy: reviewerId,
        timestamp: new Date(),
        previousStatus,
        newStatus,
        notes,
      },
    ];

    const saved = await this.sofRepo.save(verification);

    // Audit log
    await this.auditService.log({
      tenantId: verification.tenantId,
      action: approved
        ? ComplianceAuditAction.SOF_VERIFICATION_APPROVED
        : ComplianceAuditAction.SOF_VERIFICATION_REJECTED,
      playerId: verification.playerId,
      performedBy: reviewerId,
      targetId: verificationId,
      targetType: 'sof_verification',
      description: approved ? 'SOF verification approved' : 'SOF verification rejected',
      previousState: { status: previousStatus },
      newState: { status: newStatus },
      metadata: { notes },
    });

    return saved;
  }

  /**
   * Get active (verified and not expired) SOF verification
   */
  async getActiveVerification(
    tenantId: string,
    playerId: string,
  ): Promise<SOFVerification | null> {
    return this.sofRepo.findOne({
      where: {
        tenantId,
        playerId,
        status: SOFStatus.VERIFIED,
      },
      order: { verifiedAt: 'DESC' },
    });
  }

  /**
   * Get pending SOF verification
   */
  async getPendingVerification(
    tenantId: string,
    playerId: string,
  ): Promise<SOFVerification | null> {
    return this.sofRepo
      .createQueryBuilder('sof')
      .where('sof.tenantId = :tenantId', { tenantId })
      .andWhere('sof.playerId = :playerId', { playerId })
      .andWhere('sof.status IN (:...statuses)', {
        statuses: [
          SOFStatus.PENDING,
          SOFStatus.DOCUMENTS_REQUESTED,
          SOFStatus.DOCUMENTS_SUBMITTED,
          SOFStatus.UNDER_REVIEW,
          SOFStatus.ADDITIONAL_INFO_REQUIRED,
        ],
      })
      .orderBy('sof.createdAt', 'DESC')
      .getOne();
  }

  /**
   * Get all SOF verifications for a player
   */
  async getPlayerVerifications(
    tenantId: string,
    playerId: string,
  ): Promise<SOFVerification[]> {
    return this.sofRepo.find({
      where: { tenantId, playerId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get verification by ID
   */
  async getVerification(verificationId: string): Promise<SOFVerification | null> {
    return this.sofRepo.findOne({ where: { id: verificationId } });
  }

  /**
   * Get all pending verifications for review
   */
  async getPendingReviews(
    tenantId: string,
    page = 0,
    limit = 50,
  ): Promise<{ data: SOFVerification[]; total: number }> {
    const [data, total] = await this.sofRepo.findAndCount({
      where: {
        tenantId,
        status: SOFStatus.DOCUMENTS_SUBMITTED,
      },
      order: { createdAt: 'ASC' },
      skip: page * limit,
      take: limit,
    });

    return { data, total };
  }

  /**
   * Check if player can transact (SOF not blocking)
   */
  async canTransact(
    tenantId: string,
    playerId: string,
    jurisdiction: string,
    totalDeposits: number,
    currency: string,
  ): Promise<{
    allowed: boolean;
    reason?: string;
    sofRequired: boolean;
  }> {
    const { required, threshold, thresholdCurrency } = await this.checkSOFRequired(
      tenantId,
      playerId,
      jurisdiction,
      totalDeposits,
      currency,
    );

    if (!required) {
      return { allowed: true, sofRequired: false };
    }

    // Check if there's a verified SOF
    const verified = await this.getActiveVerification(tenantId, playerId);
    if (verified) {
      // Check if expired
      if (verified.expiresAt && new Date() > verified.expiresAt) {
        return {
          allowed: false,
          reason: 'SOF verification has expired. Please submit new documentation.',
          sofRequired: true,
        };
      }
      return { allowed: true, sofRequired: false };
    }

    // Check if verification is pending
    const pending = await this.getPendingVerification(tenantId, playerId);
    if (pending) {
      // Allow limited activity while pending
      const config = getJurisdictionConfig(jurisdiction);
      const pendingLimit = threshold * 1.5; // Allow 50% more during review

      if (totalDeposits < pendingLimit) {
        return {
          allowed: true,
          sofRequired: true,
          reason: 'SOF verification in progress. Please complete the verification.',
        };
      }

      return {
        allowed: false,
        reason: 'Deposit limit reached. Please complete SOF verification.',
        sofRequired: true,
      };
    }

    // No verification exists - need to request
    return {
      allowed: false,
      reason: `Source of Funds verification required. Deposits exceed ${threshold} ${thresholdCurrency} threshold.`,
      sofRequired: true,
    };
  }
}
