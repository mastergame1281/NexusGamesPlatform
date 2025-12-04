import { Injectable, BadRequestException, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as speakeasy from 'speakeasy';
import * as qrcode from 'qrcode';
import * as crypto from 'crypto';

export interface MfaEnrollmentData {
  secret: string;
  qrCode: string;
  recoveryCodes: string[];
}

@Injectable()
export class MfaService {
  private readonly logger = new Logger(MfaService.name);
  private readonly issuer: string;

  constructor(private readonly configService: ConfigService) {
    this.issuer = this.configService.get<string>('MFA_ISSUER', 'NexusGames');
  }

  /**
   * Generate TOTP secret and QR code for enrollment
   */
  async generateMfaSecret(userEmail: string): Promise<MfaEnrollmentData> {
    // Generate TOTP secret
    const secret = speakeasy.generateSecret({
      name: `${this.issuer} (${userEmail})`,
      issuer: this.issuer,
      length: 32,
    });

    // Generate QR code
    const qrCodeUrl = await qrcode.toDataURL(secret.otpauth_url!);

    // Generate recovery codes
    const recoveryCodes = this.generateRecoveryCodes(10);

    this.logger.log(`MFA secret generated for user: ${userEmail}`);

    return {
      secret: secret.base32,
      qrCode: qrCodeUrl,
      recoveryCodes,
    };
  }

  /**
   * Verify TOTP code
   */
  verifyTotpCode(secret: string, code: string): boolean {
    const window = this.configService.get<number>('MFA_WINDOW', 1);

    const verified = speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token: code,
      window,
    });

    if (verified) {
      this.logger.log('TOTP code verified successfully');
    } else {
      this.logger.warn('TOTP code verification failed');
    }

    return verified;
  }

  /**
   * Generate recovery codes
   */
  private generateRecoveryCodes(count: number): string[] {
    const codes: string[] = [];

    for (let i = 0; i < count; i++) {
      // Generate 8-character alphanumeric code
      const code = crypto.randomBytes(4).toString('hex').toUpperCase();
      codes.push(`${code.slice(0, 4)}-${code.slice(4, 8)}`);
    }

    return codes;
  }

  /**
   * Hash recovery code for storage
   */
  hashRecoveryCode(code: string): string {
    return crypto.createHash('sha256').update(code).digest('hex');
  }

  /**
   * Verify recovery code
   */
  verifyRecoveryCode(hashedCode: string, providedCode: string): boolean {
    const providedHash = this.hashRecoveryCode(providedCode);
    return hashedCode === providedHash;
  }
}
