import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  GoneException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { randomInt } from 'crypto';

import { TwilioVerifyService } from './twilio-verify.service';
import {
  VerificationAttempt,
  VerificationType,
  VerificationStatus,
  VerificationPurpose,
} from './entities/verification-attempt.entity';
import { VerifiedContact } from './entities/verified-contact.entity';
import { AuditService } from '../audit/audit.service';
import { KnockService } from '../knock/knock.service';
import { KnockWorkflowService } from '../knock/knock-workflow.service';

export interface SendOtpRequest {
  userId?: string;
  contact: string;
  type: VerificationType;
  purpose: VerificationPurpose;
  ipAddress?: string;
  userAgent?: string;
  tenantId?: string;
}

export interface VerifyOtpRequest {
  contact: string;
  code: string;
  purpose: VerificationPurpose;
  userId?: string;
}

export interface VerificationResult {
  success: boolean;
  message: string;
  attemptsRemaining?: number;
  expiresAt?: Date;
}

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);
  private readonly otpExpiryMinutes: number;
  private readonly maxDailyAttempts: number;
  private readonly cooldownMinutes: number;

  constructor(
    @InjectRepository(VerificationAttempt)
    private readonly attemptRepo: Repository<VerificationAttempt>,
    @InjectRepository(VerifiedContact)
    private readonly verifiedRepo: Repository<VerifiedContact>,
    private readonly twilio: TwilioVerifyService,
    private readonly knockService: KnockService,
    private readonly knockWorkflow: KnockWorkflowService,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
  ) {
    this.otpExpiryMinutes = this.config.get<number>('verification.otpExpiryMinutes') || 10;
    this.maxDailyAttempts = this.config.get<number>('verification.maxDailyAttempts') || 5;
    this.cooldownMinutes = this.config.get<number>('verification.cooldownMinutes') || 1;
  }

  /**
   * Send OTP verification code
   */
  async sendOtp(request: SendOtpRequest): Promise<VerificationResult> {
    const normalizedContact = this.normalizeContact(request.contact, request.type);

    // Check rate limits
    await this.checkRateLimits(normalizedContact);

    // Cancel any pending verifications for this contact/purpose
    await this.cancelPendingVerifications(normalizedContact, request.purpose);

    const expiresAt = new Date(Date.now() + this.otpExpiryMinutes * 60 * 1000);
    let externalId: string | undefined;
    let otp: string | undefined;

    if (request.type === VerificationType.EMAIL) {
      // Email: generate OTP locally and send via Knock → Resend
      otp = this.generateOtp();

      // Identify user in Knock so email channel is set
      const knockUserId = request.userId || normalizedContact;
      await this.knockService.identifyUser({
        id: knockUserId,
        email: normalizedContact,
      });

      // Trigger email-verification workflow
      const knockResult = await this.knockWorkflow.notifyEmailVerification(
        knockUserId,
        {
          otp,
          email: normalizedContact,
          expiresInMinutes: this.otpExpiryMinutes,
        },
        request.tenantId,
      );
      externalId = knockResult.workflowRunId;
    } else {
      // SMS/WhatsApp: send via Twilio Verify
      const result = await this.twilio.sendVerification(normalizedContact, request.type);
      externalId = result.sid;
    }

    // Create attempt record
    const attempt = this.attemptRepo.create({
      userId: request.userId,
      contact: normalizedContact,
      type: request.type,
      purpose: request.purpose,
      status: VerificationStatus.PENDING,
      externalId,
      otp,
      expiresAt,
      ipAddress: request.ipAddress,
      userAgent: request.userAgent,
    });

    await this.attemptRepo.save(attempt);

    // Audit log
    await this.audit.log({
      action: 'VERIFICATION_SENT',
      playerId: request.userId,
      metadata: {
        resourceType: 'verification',
        resourceId: attempt.id,
        type: request.type,
        purpose: request.purpose,
        contact: this.maskContact(normalizedContact),
        channel: request.type === VerificationType.EMAIL ? 'knock' : 'twilio',
      },
      ipAddress: request.ipAddress,
    });

    this.logger.log(
      `OTP sent to ${this.maskContact(normalizedContact)} for ${request.purpose} via ${request.type === VerificationType.EMAIL ? 'Knock' : 'Twilio'}`,
    );

    return {
      success: true,
      message: `Verification code sent to ${this.maskContact(normalizedContact)}`,
      expiresAt,
    };
  }

  /**
   * Verify OTP code
   */
  async verifyOtp(request: VerifyOtpRequest): Promise<VerificationResult> {
    const normalizedContact = this.normalizeContact(
      request.contact,
      this.detectContactType(request.contact),
    );

    // Find pending attempt
    const attempt = await this.attemptRepo.findOne({
      where: {
        contact: normalizedContact,
        purpose: request.purpose,
        status: VerificationStatus.PENDING,
        expiresAt: MoreThan(new Date()),
      },
      order: { createdAt: 'DESC' },
    });

    if (!attempt) {
      throw new GoneException('No pending verification found or code expired');
    }

    // Check max attempts
    if (attempt.attemptsCount >= attempt.maxAttempts) {
      attempt.status = VerificationStatus.MAX_ATTEMPTS;
      await this.attemptRepo.save(attempt);
      throw new HttpException('Maximum verification attempts reached', HttpStatus.TOO_MANY_REQUESTS);
    }

    // Increment attempt count
    attempt.attemptsCount += 1;
    await this.attemptRepo.save(attempt);

    let isValid: boolean;
    let failureStatus: string | undefined;

    if (attempt.type === VerificationType.EMAIL) {
      // Email: verify against locally stored OTP
      isValid = attempt.otp === request.code;
      if (!isValid) {
        failureStatus = 'pending'; // code mismatch
      }
    } else {
      // SMS/WhatsApp: verify with Twilio
      const result = await this.twilio.checkVerification(normalizedContact, request.code);
      isValid = result.valid;
      failureStatus = result.status;
    }

    if (!isValid) {
      const remaining = attempt.maxAttempts - attempt.attemptsCount;

      // Audit failed attempt
      await this.audit.log({
        action: 'VERIFICATION_FAILED',
        playerId: request.userId,
        metadata: {
          resourceType: 'verification',
          resourceId: attempt.id,
          attemptsRemaining: remaining,
          status: failureStatus,
        },
      });

      if (failureStatus === 'max_attempts_reached' || remaining <= 0) {
        attempt.status = VerificationStatus.MAX_ATTEMPTS;
        await this.attemptRepo.save(attempt);
        throw new HttpException('Maximum verification attempts reached', HttpStatus.TOO_MANY_REQUESTS);
      }

      if (failureStatus === 'expired') {
        attempt.status = VerificationStatus.EXPIRED;
        await this.attemptRepo.save(attempt);
        throw new GoneException('Verification code expired');
      }

      return {
        success: false,
        message: 'Invalid verification code',
        attemptsRemaining: remaining,
      };
    }

    // Success! Update attempt and create/update verified contact
    attempt.status = VerificationStatus.APPROVED;
    attempt.verifiedAt = new Date();
    await this.attemptRepo.save(attempt);

    // Save verified contact
    await this.saveVerifiedContact(
      request.userId || attempt.userId,
      normalizedContact,
      attempt.type,
    );

    // Audit success
    await this.audit.log({
      action: 'VERIFICATION_SUCCESS',
      playerId: request.userId || attempt.userId,
      metadata: {
        resourceType: 'verification',
        resourceId: attempt.id,
        type: attempt.type,
        purpose: attempt.purpose,
      },
    });

    this.logger.log(
      `OTP verified for ${this.maskContact(normalizedContact)} (${request.purpose})`,
    );

    return {
      success: true,
      message: 'Verification successful',
    };
  }

  /**
   * Cancel a pending verification
   */
  async cancelVerification(
    contact: string,
    purpose: VerificationPurpose,
  ): Promise<void> {
    const normalizedContact = this.normalizeContact(
      contact,
      this.detectContactType(contact),
    );

    await this.cancelPendingVerifications(normalizedContact, purpose);
  }

  /**
   * Check if a contact is verified for a user
   */
  async isContactVerified(userId: string, contact: string): Promise<boolean> {
    const normalizedContact = this.normalizeContact(
      contact,
      this.detectContactType(contact),
    );

    const verified = await this.verifiedRepo.findOne({
      where: { userId, contact: normalizedContact },
    });

    return !!verified;
  }

  /**
   * Get all verified contacts for a user
   */
  async getVerifiedContacts(userId: string): Promise<VerifiedContact[]> {
    return this.verifiedRepo.find({ where: { userId } });
  }

  /**
   * Remove a verified contact
   */
  async removeVerifiedContact(
    userId: string,
    contact: string,
  ): Promise<boolean> {
    const normalizedContact = this.normalizeContact(
      contact,
      this.detectContactType(contact),
    );

    const result = await this.verifiedRepo.delete({
      userId,
      contact: normalizedContact,
    });

    if ((result.affected ?? 0) > 0) {
      await this.audit.log({
        action: 'VERIFIED_CONTACT_REMOVED',
        playerId: userId,
        metadata: {
          resourceType: 'verified_contact',
          contact: this.maskContact(normalizedContact),
        },
      });
    }

    return (result.affected ?? 0) > 0;
  }

  /**
   * Set a contact as primary
   */
  async setPrimaryContact(
    userId: string,
    contact: string,
    type: VerificationType,
  ): Promise<void> {
    const normalizedContact = this.normalizeContact(contact, type);

    // Unset current primary
    await this.verifiedRepo.update(
      { userId, type, isPrimary: true },
      { isPrimary: false },
    );

    // Set new primary
    await this.verifiedRepo.update(
      { userId, contact: normalizedContact },
      { isPrimary: true },
    );
  }

  /**
   * Resend OTP for pending verification
   */
  async resendOtp(
    contact: string,
    purpose: VerificationPurpose,
    ipAddress?: string,
    tenantId?: string,
  ): Promise<VerificationResult> {
    const normalizedContact = this.normalizeContact(
      contact,
      this.detectContactType(contact),
    );

    // Find the most recent attempt
    const attempt = await this.attemptRepo.findOne({
      where: {
        contact: normalizedContact,
        purpose,
      },
      order: { createdAt: 'DESC' },
    });

    if (!attempt) {
      throw new BadRequestException('No verification found to resend');
    }

    // Check cooldown
    const timeSinceLastSend = Date.now() - attempt.createdAt.getTime();
    const cooldownMs = this.cooldownMinutes * 60 * 1000;

    if (timeSinceLastSend < cooldownMs) {
      const waitSeconds = Math.ceil((cooldownMs - timeSinceLastSend) / 1000);
      throw new HttpException(
        `Please wait ${waitSeconds} seconds before requesting a new code`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Send new OTP
    return this.sendOtp({
      userId: attempt.userId,
      contact: normalizedContact,
      type: attempt.type,
      purpose,
      ipAddress,
      tenantId,
    });
  }

  // ============ Private Methods ============

  private async checkRateLimits(contact: string): Promise<void> {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const dailyCount = await this.attemptRepo.count({
      where: {
        contact,
        createdAt: MoreThan(oneDayAgo),
      },
    });

    if (dailyCount >= this.maxDailyAttempts) {
      throw new HttpException(
        'Daily verification limit reached. Please try again tomorrow.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Check cooldown from last send
    const lastAttempt = await this.attemptRepo.findOne({
      where: { contact },
      order: { createdAt: 'DESC' },
    });

    if (lastAttempt) {
      const timeSinceLastSend = Date.now() - lastAttempt.createdAt.getTime();
      const cooldownMs = this.cooldownMinutes * 60 * 1000;

      if (timeSinceLastSend < cooldownMs) {
        const waitSeconds = Math.ceil((cooldownMs - timeSinceLastSend) / 1000);
        throw new HttpException(
          `Please wait ${waitSeconds} seconds before requesting a new code`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }

  private async cancelPendingVerifications(
    contact: string,
    purpose: VerificationPurpose,
  ): Promise<void> {
    const pending = await this.attemptRepo.find({
      where: {
        contact,
        purpose,
        status: VerificationStatus.PENDING,
      },
    });

    for (const attempt of pending) {
      attempt.status = VerificationStatus.CANCELLED;
      await this.attemptRepo.save(attempt);
      // Only cancel via Twilio for SMS/WhatsApp (email uses Knock, no cancel needed)
      if (attempt.type !== VerificationType.EMAIL && attempt.externalId) {
        await this.twilio.cancelVerification(attempt.externalId);
      }
    }
  }

  private generateOtp(): string {
    return randomInt(100000, 999999).toString();
  }

  private async saveVerifiedContact(
    userId: string | undefined,
    contact: string,
    type: VerificationType,
  ): Promise<void> {
    if (!userId) return;

    let verified = await this.verifiedRepo.findOne({
      where: { userId, contact },
    });

    if (verified) {
      verified.lastVerifiedAt = new Date();
      verified.verificationCount += 1;
    } else {
      // Check if this is the first contact of this type
      const existingCount = await this.verifiedRepo.count({
        where: { userId, type },
      });

      verified = this.verifiedRepo.create({
        userId,
        contact,
        type,
        isPrimary: existingCount === 0, // First one is primary
        verifiedAt: new Date(),
        lastVerifiedAt: new Date(),
      });
    }

    await this.verifiedRepo.save(verified);
  }

  private normalizeContact(contact: string, type: VerificationType): string {
    if (type === VerificationType.EMAIL) {
      return contact.toLowerCase().trim();
    }
    // Phone number - remove spaces and ensure + prefix
    let phone = contact.replace(/\s+/g, '').trim();
    if (!phone.startsWith('+')) {
      phone = '+' + phone;
    }
    return phone;
  }

  private detectContactType(contact: string): VerificationType {
    if (contact.includes('@')) {
      return VerificationType.EMAIL;
    }
    return VerificationType.SMS;
  }

  private maskContact(contact: string): string {
    if (contact.includes('@')) {
      const [local, domain] = contact.split('@');
      return `${local.slice(0, 2)}***@${domain}`;
    }
    return `${contact.slice(0, 4)}****${contact.slice(-2)}`;
  }
}
