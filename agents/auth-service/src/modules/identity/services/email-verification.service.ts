import {
  Injectable,
  Logger,
  BadRequestException,
  HttpException,
  HttpStatus,
  GoneException,
} from '@nestjs/common';
import { EmailOtpRepository } from '../repositories/email-otp.repository';
import { OtpPurpose, OtpStatus } from '../entities/email-otp.entity';
import { KnockEmailService } from './knock-email.service';
import { UserRepository } from '../repositories/user.repository';

export interface SendVerificationResult {
  success: boolean;
  message: string;
  expiresAt?: Date;
}

export interface VerifyOtpResult {
  success: boolean;
  message: string;
  attemptsRemaining?: number;
}

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);
  private readonly OTP_EXPIRY_MINUTES = 10;
  private readonly MAX_DAILY_SENDS = 5;
  private readonly COOLDOWN_MINUTES = 1;

  constructor(
    private readonly otpRepository: EmailOtpRepository,
    private readonly knockEmail: KnockEmailService,
    private readonly userRepository: UserRepository,
  ) {}

  async sendVerificationOtp(
    userId: string,
    email: string,
    tenantId: string,
  ): Promise<SendVerificationResult> {
    // Rate limit check - max sends per day
    const recentCount = await this.otpRepository.getRecentCount(email, 24 * 60);
    if (recentCount >= this.MAX_DAILY_SENDS) {
      throw new HttpException(
        'Daily verification limit reached. Please try again tomorrow.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Cooldown check
    const lastOtp = await this.otpRepository.findPendingOtp(
      email,
      OtpPurpose.EMAIL_VERIFICATION,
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
      email,
      purpose: OtpPurpose.EMAIL_VERIFICATION,
      tenantId,
      expiryMinutes: this.OTP_EXPIRY_MINUTES,
    });

    // Send via Knock
    const sent = await this.knockEmail.sendVerificationEmail({
      userId,
      email,
      otp: otpRecord.otp,
      expiresInMinutes: this.OTP_EXPIRY_MINUTES,
      tenantId,
    });

    if (!sent) {
      this.logger.warn(`Failed to send verification email to ${email}`);
    }

    return {
      success: true,
      message: `Verification code sent to ${this.maskEmail(email)}`,
      expiresAt: otpRecord.expiresAt,
    };
  }

  async verifyOtp(
    email: string,
    code: string,
    tenantId: string,
  ): Promise<VerifyOtpResult> {
    const otpRecord = await this.otpRepository.findPendingOtp(
      email,
      OtpPurpose.EMAIL_VERIFICATION,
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

    // Update user's emailVerified flag
    const user = await this.userRepository.findByEmail(email, tenantId);
    if (user) {
      await this.userRepository.update(user.id, {
        emailVerified: true,
        emailVerifiedAt: new Date(),
      });
      this.logger.log(`Email verified for user ${user.id}`);
    }

    return {
      success: true,
      message: 'Email verified successfully',
    };
  }

  async resendVerificationOtp(
    userId: string,
    email: string,
    tenantId: string,
  ): Promise<SendVerificationResult> {
    return this.sendVerificationOtp(userId, email, tenantId);
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }
}
