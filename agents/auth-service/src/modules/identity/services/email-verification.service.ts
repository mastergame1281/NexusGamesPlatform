import {
  Injectable,
  Logger,
  BadRequestException,
  HttpException,
  HttpStatus,
  GoneException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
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
  private readonly gammatrixUrl: string;
  private readonly internalApiKey: string;

  constructor(
    private readonly otpRepository: EmailOtpRepository,
    private readonly knockEmail: KnockEmailService,
    private readonly userRepository: UserRepository,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {
    this.gammatrixUrl = this.configService.get('GAMMATRIX_URL', 'http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000');
    this.internalApiKey = this.configService.get('INTERNAL_API_KEY', 'internal-api-key');
  }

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

    // Update user's emailVerified flag in auth-service DB
    const user = await this.userRepository.findByEmail(email, tenantId);
    if (user) {
      await this.userRepository.update(user.id, {
        emailVerified: true,
        emailVerifiedAt: new Date(),
      });
      this.logger.log(`Email verified for user ${user.id}`);

      // Sync emailVerified to gammatrix-core (fire and forget)
      this.syncEmailVerifiedToGammatrix(user.id).catch((err) => {
        this.logger.error(`Failed to sync emailVerified to gammatrix-core for ${user.id}: ${err.message}`);
      });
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

  /**
   * Sync emailVerified flag to gammatrix-core via internal API
   */
  private async syncEmailVerifiedToGammatrix(userId: string): Promise<void> {
    const headers = { 'X-Internal-Api-Key': this.internalApiKey };

    await firstValueFrom(
      this.httpService.patch(
        `${this.gammatrixUrl}/api/v1/internal/players/${userId}/email-verified`,
        {},
        { headers, timeout: 5000 },
      ),
    );

    this.logger.log(`Email verified synced to gammatrix-core for user ${userId}`);
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }
}
