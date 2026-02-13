import {
  Injectable,
  Logger,
  BadRequestException,
  HttpException,
  HttpStatus,
  GoneException,
} from '@nestjs/common';
import { SmsOtpRepository } from '../repositories/sms-otp.repository';
import { SmsOtpPurpose, SmsOtpStatus } from '../entities/sms-otp.entity';
import { KnockSmsService } from './knock-sms.service';
import { UserRepository } from '../repositories/user.repository';

export interface SendSmsVerificationResult {
  success: boolean;
  message: string;
  expiresAt?: Date;
}

export interface VerifySmsOtpResult {
  success: boolean;
  message: string;
  attemptsRemaining?: number;
}

@Injectable()
export class SmsVerificationService {
  private readonly logger = new Logger(SmsVerificationService.name);
  private readonly OTP_EXPIRY_MINUTES = 10;
  private readonly MAX_DAILY_SENDS = 5;
  private readonly COOLDOWN_MINUTES = 1;

  constructor(
    private readonly otpRepository: SmsOtpRepository,
    private readonly knockSms: KnockSmsService,
    private readonly userRepository: UserRepository,
  ) {}

  async sendVerificationOtp(
    userId: string,
    phoneNumber: string,
    tenantId: string,
  ): Promise<SendSmsVerificationResult> {
    const normalizedPhone = this.normalizePhone(phoneNumber);

    // Rate limit check - max sends per day
    const recentCount = await this.otpRepository.getRecentCount(normalizedPhone, 24 * 60);
    if (recentCount >= this.MAX_DAILY_SENDS) {
      throw new HttpException(
        'Daily verification limit reached. Please try again tomorrow.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Cooldown check
    const lastOtp = await this.otpRepository.findPendingOtp(
      normalizedPhone,
      SmsOtpPurpose.PHONE_VERIFICATION,
    );
    if (lastOtp) {
      const timeSinceLastSend = Date.now() - lastOtp.createdAt.getTime();
      const cooldownMs = this.COOLDOWN_MINUTES * 60 * 1000;
      if (timeSinceLastSend < cooldownMs) {
        const waitSeconds = Math.ceil((cooldownMs - timeSinceLastSend) / 1000);
        throw new HttpException(
          `Please wait ${waitSeconds} seconds before requesting a new code`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // Create new OTP
    const otpRecord = await this.otpRepository.create({
      phoneNumber: normalizedPhone,
      purpose: SmsOtpPurpose.PHONE_VERIFICATION,
      tenantId,
      expiryMinutes: this.OTP_EXPIRY_MINUTES,
    });

    // Send via Knock
    const sent = await this.knockSms.sendVerificationSms({
      userId,
      phoneNumber: normalizedPhone,
      otp: otpRecord.otp,
      expiresInMinutes: this.OTP_EXPIRY_MINUTES,
      tenantId,
    });

    if (!sent) {
      this.logger.warn(`Failed to send verification SMS to ${this.maskPhone(normalizedPhone)}`);
    }

    return {
      success: true,
      message: `Verification code sent to ${this.maskPhone(normalizedPhone)}`,
      expiresAt: otpRecord.expiresAt,
    };
  }

  async verifyOtp(
    phoneNumber: string,
    code: string,
    tenantId: string,
  ): Promise<VerifySmsOtpResult> {
    const normalizedPhone = this.normalizePhone(phoneNumber);

    const otpRecord = await this.otpRepository.findPendingOtp(
      normalizedPhone,
      SmsOtpPurpose.PHONE_VERIFICATION,
    );

    if (!otpRecord) {
      throw new GoneException('No pending verification found or code expired');
    }

    // Check max attempts
    if (otpRecord.attempts >= otpRecord.maxAttempts) {
      await this.otpRepository.markExpired(otpRecord.id);
      throw new HttpException(
        'Maximum verification attempts reached. Please request a new code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Increment attempts
    await this.otpRepository.incrementAttempts(otpRecord.id);

    // Verify code
    if (otpRecord.otp !== code) {
      const remaining = otpRecord.maxAttempts - otpRecord.attempts - 1;
      return {
        success: false,
        message: 'Invalid verification code',
        attemptsRemaining: remaining,
      };
    }

    // Success - mark OTP as verified
    await this.otpRepository.markVerified(otpRecord.id);

    // Update user's phoneVerified flag
    const user = await this.userRepository.findByPhoneNumber(normalizedPhone, tenantId);
    if (user) {
      await this.userRepository.update(user.id, {
        phoneVerified: true,
        phoneVerifiedAt: new Date(),
      } as any);
      this.logger.log(`Phone verified for user ${user.id}`);
    }

    return {
      success: true,
      message: 'Phone number verified successfully',
    };
  }

  async resendVerificationOtp(
    userId: string,
    phoneNumber: string,
    tenantId: string,
  ): Promise<SendSmsVerificationResult> {
    return this.sendVerificationOtp(userId, phoneNumber, tenantId);
  }

  private normalizePhone(phone: string): string {
    let normalized = phone.replace(/[\s\-\(\)\.]/g, '').trim();
    if (!normalized.startsWith('+')) {
      normalized = '+' + normalized;
    }
    return normalized;
  }

  private maskPhone(phone: string): string {
    if (phone.length <= 6) return '****';
    return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
  }
}
