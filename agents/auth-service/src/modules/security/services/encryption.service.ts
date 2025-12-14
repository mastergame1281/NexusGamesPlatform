import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

/**
 * Encryption Service - PCI DSS Requirement 3 & 4, ISO 27001 A.10
 *
 * Provides AES-256-GCM encryption for sensitive data at rest and in transit
 * Implements key rotation and secure key management
 */
@Injectable()
export class EncryptionService {
  private readonly logger = new Logger(EncryptionService.name);
  private readonly algorithm = 'aes-256-gcm';
  private readonly keyLength = 32; // 256 bits
  private readonly ivLength = 16; // 128 bits
  private readonly authTagLength = 16; // 128 bits

  private masterKey: Buffer;
  private keyRotationDate: Date;
  private readonly keyRotationDays = 90; // PCI DSS recommendation

  constructor(private readonly configService: ConfigService) {
    this.initializeMasterKey();
  }

  /**
   * Initialize master encryption key from environment
   * PCI DSS 3.5: Key management
   */
  private initializeMasterKey(): void {
    const keyHex = this.configService.get<string>('ENCRYPTION_MASTER_KEY');

    if (!keyHex) {
      throw new Error('ENCRYPTION_MASTER_KEY not configured - PCI DSS violation');
    }

    if (keyHex.length !== 64) { // 32 bytes = 64 hex characters
      throw new Error('ENCRYPTION_MASTER_KEY must be 256 bits (64 hex chars)');
    }

    this.masterKey = Buffer.from(keyHex, 'hex');
    this.keyRotationDate = new Date();

    this.logger.log('Encryption service initialized with AES-256-GCM');
  }

  /**
   * Encrypt plaintext using AES-256-GCM
   * PCI DSS Requirement 3: Protect stored cardholder data
   *
   * @param plaintext - Data to encrypt
   * @param key - Optional encryption key (uses master key if not provided)
   * @returns Encrypted data with IV and auth tag (format: iv:authTag:ciphertext)
   */
  encrypt(plaintext: string, key?: Buffer): string {
    try {
      const encryptionKey = key || this.masterKey;
      const iv = crypto.randomBytes(this.ivLength);

      const cipher = crypto.createCipheriv(this.algorithm, encryptionKey, iv);

      let ciphertext = cipher.update(plaintext, 'utf8', 'hex');
      ciphertext += cipher.final('hex');

      const authTag = cipher.getAuthTag();

      // Format: iv:authTag:ciphertext
      return `${iv.toString('hex')}:${authTag.toString('hex')}:${ciphertext}`;
    } catch (error) {
      this.logger.error('Encryption failed', error.stack);
      throw new Error('Encryption operation failed');
    }
  }

  /**
   * Decrypt ciphertext using AES-256-GCM
   * PCI DSS Requirement 3: Protect stored cardholder data
   *
   * @param encryptedData - Encrypted data (format: iv:authTag:ciphertext)
   * @param key - Optional decryption key (uses master key if not provided)
   * @returns Decrypted plaintext
   */
  decrypt(encryptedData: string, key?: Buffer): string {
    try {
      const parts = encryptedData.split(':');
      if (parts.length !== 3) {
        throw new Error('Invalid encrypted data format');
      }

      const [ivHex, authTagHex, ciphertext] = parts;
      const decryptionKey = key || this.masterKey;

      const iv = Buffer.from(ivHex, 'hex');
      const authTag = Buffer.from(authTagHex, 'hex');

      const decipher = crypto.createDecipheriv(this.algorithm, decryptionKey, iv);
      decipher.setAuthTag(authTag);

      let plaintext = decipher.update(ciphertext, 'hex', 'utf8');
      plaintext += decipher.final('utf8');

      return plaintext;
    } catch (error) {
      this.logger.error('Decryption failed', error.stack);
      throw new Error('Decryption operation failed');
    }
  }

  /**
   * Hash sensitive data using SHA-256 (one-way)
   * ISO 27001 A.10: Use for non-reversible PII hashing
   *
   * @param data - Data to hash
   * @returns SHA-256 hash (hex)
   */
  hashSensitiveData(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Generate a cryptographically secure random key
   *
   * @param length - Key length in bytes (default: 32 for AES-256)
   * @returns Random key buffer
   */
  generateKey(length: number = this.keyLength): Buffer {
    return crypto.randomBytes(length);
  }

  /**
   * Derive encryption key from password using PBKDF2
   * PCI DSS 8.3: Use strong cryptography
   *
   * @param password - Password to derive key from
   * @param salt - Salt (if not provided, generates new one)
   * @returns Object with derived key and salt
   */
  deriveKey(
    password: string,
    salt?: Buffer,
  ): { key: Buffer; salt: Buffer } {
    const keySalt = salt || crypto.randomBytes(16);
    const iterations = 100000; // NIST recommendation

    const key = crypto.pbkdf2Sync(
      password,
      keySalt,
      iterations,
      this.keyLength,
      'sha256',
    );

    return { key, salt: keySalt };
  }

  /**
   * Check if master key rotation is needed
   * PCI DSS 3.6: Key rotation
   *
   * @returns True if key rotation is overdue
   */
  isKeyRotationNeeded(): boolean {
    const daysSinceRotation = Math.floor(
      (Date.now() - this.keyRotationDate.getTime()) / (1000 * 60 * 60 * 24),
    );

    return daysSinceRotation >= this.keyRotationDays;
  }

  /**
   * Rotate master encryption key
   * PCI DSS 3.6: Cryptographic key changes
   *
   * @param newKeyHex - New master key (64 hex characters)
   */
  rotateMasterKey(newKeyHex: string): void {
    if (newKeyHex.length !== 64) {
      throw new Error('New master key must be 256 bits (64 hex chars)');
    }

    const oldKey = this.masterKey;
    this.masterKey = Buffer.from(newKeyHex, 'hex');
    this.keyRotationDate = new Date();

    this.logger.warn('Master encryption key rotated - re-encrypt all data');
  }

  /**
   * Encrypt JSON object
   *
   * @param obj - Object to encrypt
   * @param key - Optional encryption key
   * @returns Encrypted string
   */
  encryptObject(obj: any, key?: Buffer): string {
    const json = JSON.stringify(obj);
    return this.encrypt(json, key);
  }

  /**
   * Decrypt to JSON object
   *
   * @param encryptedData - Encrypted data
   * @param key - Optional decryption key
   * @returns Decrypted object
   */
  decryptObject<T = any>(encryptedData: string, key?: Buffer): T {
    const json = this.decrypt(encryptedData, key);
    return JSON.parse(json);
  }
}
