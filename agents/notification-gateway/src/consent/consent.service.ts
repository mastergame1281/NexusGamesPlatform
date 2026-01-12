import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { MarketingConsent, ConsentType } from './entities/marketing-consent.entity';
import { AuditService } from '../audit/audit.service';

export interface RecordConsentOptions {
  ipAddress?: string;
  userAgent?: string;
  source?: string;
}

@Injectable()
export class ConsentService {
  private readonly logger = new Logger(ConsentService.name);

  constructor(
    @InjectRepository(MarketingConsent)
    private readonly consentRepo: Repository<MarketingConsent>,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Check if player has marketing consent (GDPR compliant)
   * Returns false if no consent record exists (opt-in required)
   */
  async hasMarketingConsent(playerId: string): Promise<boolean> {
    const consent = await this.consentRepo.findOne({
      where: { playerId, type: 'marketing' },
      order: { createdAt: 'DESC' },
    });

    return consent?.consented === true;
  }

  /**
   * Check if player has consent for a specific type
   */
  async hasConsent(playerId: string, type: ConsentType): Promise<boolean> {
    const consent = await this.consentRepo.findOne({
      where: { playerId, type },
      order: { createdAt: 'DESC' },
    });

    // For marketing, explicit opt-in required (GDPR)
    if (type === 'marketing') {
      return consent?.consented === true;
    }

    // For transactional and RG, default to true unless explicitly opted out
    if (!consent) {
      return true;
    }

    return consent.consented;
  }

  /**
   * Record a consent decision (creates audit trail)
   */
  async recordConsent(
    playerId: string,
    type: ConsentType,
    consented: boolean,
    options: RecordConsentOptions = {},
  ): Promise<MarketingConsent> {
    const consent = this.consentRepo.create({
      playerId,
      type,
      consented,
      ipAddress: options.ipAddress,
      userAgent: options.userAgent,
      source: options.source || 'api',
    });

    const saved = await this.consentRepo.save(consent);

    // Audit trail
    await this.auditService.log({
      action: 'consent_recorded',
      playerId,
      metadata: {
        consentId: saved.id,
        type,
        consented,
        source: options.source,
      },
    });

    this.logger.log(
      `Consent recorded for player ${playerId}: ${type} = ${consented}`,
    );

    return saved;
  }

  /**
   * Get consent history for a player (for GDPR data export)
   */
  async getConsentHistory(playerId: string): Promise<MarketingConsent[]> {
    return this.consentRepo.find({
      where: { playerId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get current consent status for all types
   */
  async getCurrentConsentStatus(
    playerId: string,
  ): Promise<Record<ConsentType, boolean>> {
    const types: ConsentType[] = ['marketing', 'transactional', 'rg_communications'];
    const status: Record<ConsentType, boolean> = {
      marketing: false,
      transactional: true,
      rg_communications: true,
    };

    for (const type of types) {
      status[type] = await this.hasConsent(playerId, type);
    }

    return status;
  }

  /**
   * Withdraw all consents (GDPR right to withdraw)
   */
  async withdrawAllConsents(
    playerId: string,
    options: RecordConsentOptions = {},
  ): Promise<void> {
    const types: ConsentType[] = ['marketing', 'transactional', 'rg_communications'];

    for (const type of types) {
      await this.recordConsent(playerId, type, false, {
        ...options,
        source: options.source || 'withdrawal_request',
      });
    }

    this.logger.log(`All consents withdrawn for player ${playerId}`);
  }

  /**
   * Delete all consent records for a player (GDPR right to erasure)
   * Note: This should be called as part of account deletion
   */
  async deleteConsentRecords(playerId: string): Promise<number> {
    const result = await this.consentRepo.delete({ playerId });

    await this.auditService.log({
      action: 'consent_records_deleted',
      playerId,
      metadata: { deletedCount: result.affected },
    });

    this.logger.log(
      `Deleted ${result.affected} consent records for player ${playerId}`,
    );

    return result.affected ?? 0;
  }
}
