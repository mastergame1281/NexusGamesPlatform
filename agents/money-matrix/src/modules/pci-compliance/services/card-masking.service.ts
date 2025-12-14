import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import {
  MaskedCard,
  CardToken,
  DetokenizedCard,
  TokenizeCardDto,
  DetokenizeCardDto,
} from '../dto/pci.dto';

/**
 * PCI DSS Requirement 3: Protect stored cardholder data
 * - Never store full PAN after authorization
 * - Mask PAN when displayed
 * - Tokenize for secure storage
 */
@Injectable()
export class CardMaskingService {
  private readonly logger = new Logger(CardMaskingService.name);
  private readonly encryptionKey: Buffer;
  private readonly algorithm = 'aes-256-gcm';
  private readonly tokenStore = new Map<string, EncryptedCardData>();

  constructor(private readonly configService: ConfigService) {
    // PCI DSS: Use strong cryptography for encryption
    const key = this.configService.get<string>('PCI_ENCRYPTION_KEY');
    if (!key || key.length < 32) {
      throw new Error('PCI_ENCRYPTION_KEY must be at least 32 characters');
    }
    this.encryptionKey = Buffer.from(key.substring(0, 32));
  }

  /**
   * PCI DSS Requirement 3.3: Mask PAN when displayed
   * Shows only first 6 and last 4 digits
   */
  maskPan(pan: string, maskChar: string = '*'): MaskedCard {
    if (!pan || pan.length < 13 || pan.length > 19) {
      this.logger.warn('Invalid PAN format for masking');
      return {
        maskedPan: maskChar.repeat(16),
        last4: '****',
        first6: '******',
      };
    }

    // Remove non-numeric characters
    const cleanPan = pan.replace(/\D/g, '');

    const first6 = cleanPan.substring(0, 6);
    const last4 = cleanPan.substring(cleanPan.length - 4);
    const middleLength = cleanPan.length - 10;
    const maskedMiddle = maskChar.repeat(middleLength);

    // Format: XXXXXX******XXXX
    const maskedPan = `${first6}${maskedMiddle}${last4}`;
    const cardBrand = this.detectCardBrand(first6);

    // CRITICAL: Never log the full PAN
    this.logger.debug(`Masked PAN ending in ${last4}`);

    return {
      maskedPan,
      last4,
      first6,
      cardBrand,
    };
  }

  /**
   * PCI DSS Requirement 3.4: Render PAN unreadable
   * Generate secure token for storage
   */
  async tokenize(dto: TokenizeCardDto): Promise<CardToken> {
    const { pan, cvv, expiryDate, cardholderName, tenantId } = dto;

    // Generate unique token
    const token = this.generateToken(tenantId);

    // Encrypt card data
    const encryptedData = this.encrypt({
      pan,
      cvv,
      expiryDate,
      cardholderName,
      tenantId,
      createdAt: new Date(),
    });

    // Store encrypted data (in production, use secure database)
    this.tokenStore.set(token, encryptedData);

    const masked = this.maskPan(pan);

    // CRITICAL: Never log sensitive card data
    this.logger.debug(`Tokenized card ending in ${masked.last4} for tenant ${tenantId}`);

    return {
      token,
      maskedPan: masked.maskedPan,
      last4: masked.last4,
      first6: masked.first6,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      cardBrand: masked.cardBrand,
    };
  }

  /**
   * PCI DSS Requirement 3.4: Detokenize for processing
   * This operation MUST be audited
   */
  async detokenize(dto: DetokenizeCardDto): Promise<DetokenizedCard | null> {
    const { token, tenantId, userId, reason } = dto;

    const encryptedData = this.tokenStore.get(token);
    if (!encryptedData) {
      this.logger.warn(`Token not found: ${token.substring(0, 8)}...`);
      return null;
    }

    try {
      const decryptedData = this.decrypt(encryptedData);

      // Verify tenant ownership
      if (decryptedData.tenantId !== tenantId) {
        this.logger.error(
          `Tenant mismatch for token detokenization. User: ${userId}`,
        );
        return null;
      }

      const masked = this.maskPan(decryptedData.pan);

      // CRITICAL: Log detokenization event (caller should audit this)
      this.logger.warn(
        `DETOKENIZATION: User ${userId} accessed card ${masked.last4} - Reason: ${reason}`,
      );

      return {
        pan: decryptedData.pan,
        cvv: decryptedData.cvv,
        expiryDate: decryptedData.expiryDate,
        cardholderName: decryptedData.cardholderName,
        maskedPan: masked.maskedPan,
      };
    } catch (error) {
      this.logger.error(`Detokenization failed: ${error.message}`);
      return null;
    }
  }

  /**
   * Generate cryptographically secure token
   */
  private generateToken(tenantId: string): string {
    const randomBytes = crypto.randomBytes(32);
    const timestamp = Date.now().toString(36);
    const hash = crypto
      .createHash('sha256')
      .update(`${randomBytes.toString('hex')}${tenantId}${timestamp}`)
      .digest('hex');

    return `tok_${hash.substring(0, 48)}`;
  }

  /**
   * PCI DSS: Encrypt card data using AES-256-GCM
   */
  private encrypt(data: CardData): EncryptedCardData {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(this.algorithm, this.encryptionKey, iv);

    const plaintext = JSON.stringify(data);
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
    };
  }

  /**
   * Decrypt card data
   */
  private decrypt(data: EncryptedCardData): CardData {
    const decipher = crypto.createDecipheriv(
      this.algorithm,
      this.encryptionKey,
      Buffer.from(data.iv, 'hex'),
    );

    decipher.setAuthTag(Buffer.from(data.authTag, 'hex'));

    let decrypted = decipher.update(data.encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return JSON.parse(decrypted);
  }

  /**
   * Detect card brand from BIN (first 6 digits)
   */
  private detectCardBrand(first6: string): string {
    const bin = parseInt(first6);

    if (first6.startsWith('4')) return 'VISA';
    if (bin >= 510000 && bin <= 559999) return 'MASTERCARD';
    if (bin >= 340000 && bin <= 379999) return 'AMEX';
    if (bin >= 601100 && bin <= 601199) return 'DISCOVER';
    if (bin >= 352800 && bin <= 358999) return 'JCB';

    return 'UNKNOWN';
  }

  /**
   * Validate PAN using Luhn algorithm
   */
  validatePan(pan: string): boolean {
    const cleanPan = pan.replace(/\D/g, '');

    if (cleanPan.length < 13 || cleanPan.length > 19) {
      return false;
    }

    let sum = 0;
    let isEven = false;

    for (let i = cleanPan.length - 1; i >= 0; i--) {
      let digit = parseInt(cleanPan.charAt(i));

      if (isEven) {
        digit *= 2;
        if (digit > 9) {
          digit -= 9;
        }
      }

      sum += digit;
      isEven = !isEven;
    }

    return sum % 10 === 0;
  }

  /**
   * Clear expired tokens (should be called periodically)
   */
  clearExpiredTokens(): number {
    const now = Date.now();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    let cleared = 0;

    for (const [token, data] of this.tokenStore.entries()) {
      try {
        const decrypted = this.decrypt(data);
        if (new Date(decrypted.createdAt).getTime() < thirtyDaysAgo) {
          this.tokenStore.delete(token);
          cleared++;
        }
      } catch (error) {
        // If decryption fails, remove the token
        this.tokenStore.delete(token);
        cleared++;
      }
    }

    if (cleared > 0) {
      this.logger.log(`Cleared ${cleared} expired tokens`);
    }

    return cleared;
  }
}

interface CardData {
  pan: string;
  cvv?: string;
  expiryDate?: string;
  cardholderName?: string;
  tenantId: string;
  createdAt: Date;
}

interface EncryptedCardData {
  encrypted: string;
  iv: string;
  authTag: string;
}
