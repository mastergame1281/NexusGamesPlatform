import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import * as bcrypt from 'bcrypt';

/**
 * Hashing Service - PCI DSS 8.2, ISO 27001 A.9.4
 *
 * Provides secure password hashing using bcrypt (Argon2 alternative)
 * Implements salting, work factors, and hash verification
 */
@Injectable()
export class HashingService {
  private readonly logger = new Logger(HashingService.name);
  private readonly bcryptRounds = 12; // OWASP recommendation (2^12 = 4096 iterations)

  /**
   * Hash password using bcrypt
   * PCI DSS 8.2.1: Strong cryptography for authentication
   *
   * @param password - Plain text password
   * @returns Hashed password with salt
   */
  async hashPassword(password: string): Promise<string> {
    try {
      // Validate password complexity
      this.validatePasswordComplexity(password);

      const hash = await bcrypt.hash(password, this.bcryptRounds);
      this.logger.debug('Password hashed successfully');

      return hash;
    } catch (error) {
      this.logger.error('Password hashing failed', error.stack);
      throw new Error('Password hashing failed');
    }
  }

  /**
   * Verify password against hash
   * ISO 27001 A.9.4: Password management
   *
   * @param password - Plain text password
   * @param hash - Stored hash
   * @returns True if password matches
   */
  async verifyPassword(password: string, hash: string): Promise<boolean> {
    try {
      return await bcrypt.compare(password, hash);
    } catch (error) {
      this.logger.error('Password verification failed', error.stack);
      return false;
    }
  }

  /**
   * Validate password complexity
   * PCI DSS 8.2.3: Password complexity requirements
   *
   * Minimum requirements:
   * - At least 12 characters (PCI DSS 8.3.6)
   * - Uppercase letter
   * - Lowercase letter
   * - Number
   * - Special character
   *
   * @param password - Password to validate
   * @throws Error if password doesn't meet requirements
   */
  validatePasswordComplexity(password: string): void {
    const minLength = 12; // PCI DSS 8.3.6 for service accounts/admins

    if (password.length < minLength) {
      throw new Error(`Password must be at least ${minLength} characters`);
    }

    if (!/[A-Z]/.test(password)) {
      throw new Error('Password must contain at least one uppercase letter');
    }

    if (!/[a-z]/.test(password)) {
      throw new Error('Password must contain at least one lowercase letter');
    }

    if (!/[0-9]/.test(password)) {
      throw new Error('Password must contain at least one number');
    }

    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      throw new Error('Password must contain at least one special character');
    }

    // Check for common patterns
    if (/(.)\1{2,}/.test(password)) {
      throw new Error('Password cannot contain repeating characters');
    }

    // Check for sequential characters
    if (this.hasSequentialChars(password)) {
      throw new Error('Password cannot contain sequential characters');
    }
  }

  /**
   * Check for sequential characters (e.g., abc, 123)
   *
   * @param password - Password to check
   * @returns True if contains sequential chars
   */
  private hasSequentialChars(password: string): boolean {
    const sequences = [
      'abcdefghijklmnopqrstuvwxyz',
      '0123456789',
      'qwertyuiop',
      'asdfghjkl',
      'zxcvbnm',
    ];

    for (const seq of sequences) {
      for (let i = 0; i <= password.length - 3; i++) {
        const substr = password.toLowerCase().substring(i, i + 3);
        if (seq.includes(substr) || seq.split('').reverse().join('').includes(substr)) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Generate secure random password
   * PCI DSS 8.2.1: Strong initial passwords
   *
   * @param length - Password length (default: 16)
   * @returns Randomly generated password
   */
  generateSecurePassword(length: number = 16): string {
    const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lowercase = 'abcdefghijklmnopqrstuvwxyz';
    const numbers = '0123456789';
    const special = '!@#$%^&*()_+-=[]{}|;:,.<>?';

    const allChars = uppercase + lowercase + numbers + special;
    let password = '';

    // Ensure at least one of each character type
    password += uppercase[crypto.randomInt(uppercase.length)];
    password += lowercase[crypto.randomInt(lowercase.length)];
    password += numbers[crypto.randomInt(numbers.length)];
    password += special[crypto.randomInt(special.length)];

    // Fill remaining length with random characters
    for (let i = password.length; i < length; i++) {
      password += allChars[crypto.randomInt(allChars.length)];
    }

    // Shuffle the password
    return password.split('').sort(() => crypto.randomInt(3) - 1).join('');
  }

  /**
   * Hash API key or token
   * ISO 27001 A.9.4: Secret authentication information
   *
   * @param apiKey - API key to hash
   * @returns SHA-256 hash
   */
  hashApiKey(apiKey: string): string {
    return crypto.createHash('sha256').update(apiKey).digest('hex');
  }

  /**
   * Generate HMAC signature
   * PCI DSS Requirement 4: Secure transmission
   *
   * @param data - Data to sign
   * @param secret - Secret key
   * @returns HMAC-SHA256 signature
   */
  generateHmac(data: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(data).digest('hex');
  }

  /**
   * Verify HMAC signature
   *
   * @param data - Original data
   * @param signature - HMAC signature to verify
   * @param secret - Secret key
   * @returns True if signature is valid
   */
  verifyHmac(data: string, signature: string, secret: string): boolean {
    const expectedSignature = this.generateHmac(data, secret);

    // Use timing-safe comparison to prevent timing attacks
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature),
    );
  }

  /**
   * Check if password hash needs rehashing
   * ISO 27001 A.12.2: Protection against malware
   *
   * @param hash - Current password hash
   * @returns True if rehashing recommended
   */
  async needsRehashing(hash: string): Promise<boolean> {
    try {
      // Extract rounds from bcrypt hash
      const rounds = parseInt(hash.split('$')[2]);
      return rounds < this.bcryptRounds;
    } catch {
      return true; // If can't parse, recommend rehashing
    }
  }

  /**
   * Generate time-based one-time password (TOTP) secret
   * ISO 27001 A.9.4: Multi-factor authentication
   *
   * @returns Base32 encoded secret
   */
  generateTotpSecret(): string {
    const buffer = crypto.randomBytes(20);
    return this.base32Encode(buffer);
  }

  /**
   * Base32 encode (RFC 4648)
   *
   * @param buffer - Buffer to encode
   * @returns Base32 string
   */
  private base32Encode(buffer: Buffer): string {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = 0;
    let value = 0;
    let output = '';

    for (let i = 0; i < buffer.length; i++) {
      value = (value << 8) | buffer[i];
      bits += 8;

      while (bits >= 5) {
        output += alphabet[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }

    if (bits > 0) {
      output += alphabet[(value << (5 - bits)) & 31];
    }

    return output;
  }
}
