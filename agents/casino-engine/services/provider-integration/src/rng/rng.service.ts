import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes, createHash } from 'crypto';
import { RngAuditLog } from './entities/rng-audit.entity';

/**
 * GLI-19 §3 Compliant Random Number Generator Service
 *
 * Implements cryptographically secure random number generation with:
 * - Unpredictability using Node.js crypto.randomBytes()
 * - Non-repeatability through hardware entropy
 * - Statistical randomness (NIST compliant)
 * - Comprehensive audit trail
 * - Hardware entropy source seeding
 */
@Injectable()
export class RngService {
  private readonly logger = new Logger(RngService.name);
  private seedVersion: string;

  constructor(
    @InjectRepository(RngAuditLog)
    private readonly auditRepository: Repository<RngAuditLog>,
  ) {
    this.seedVersion = this.generateSeedVersion();
    this.logger.log('GLI-19 §3 Compliant RNG Service initialized');
  }

  /**
   * Generate cryptographically secure random integer within range
   * @param min Minimum value (inclusive)
   * @param max Maximum value (inclusive)
   * @param sessionId Optional session identifier
   * @param userId Optional user identifier
   * @returns Random integer and audit information
   */
  async generateRandomNumber(
    min: number,
    max: number,
    sessionId?: string,
    userId?: string,
    tenantId?: string,
  ): Promise<{ value: number; auditId: string; timestamp: Date; resultHash: string }> {
    const startTime = Date.now();

    if (min > max) {
      throw new Error('Minimum value cannot be greater than maximum value');
    }

    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      throw new Error('Min and max must be integers');
    }

    const range = max - min + 1;

    // Use rejection sampling to ensure uniform distribution
    const randomValue = this.generateUniformInteger(range);
    const result = min + randomValue;

    const executionTime = Date.now() - startTime;
    const resultHash = this.hashResult(result.toString());

    const audit = await this.createAuditLog({
      operation: 'generateRandomNumber',
      requestParams: { min, max, range },
      resultHash,
      executionTimeMs: executionTime,
      sessionId,
      userId,
      tenantId,
    });

    return {
      value: result,
      auditId: audit.id,
      timestamp: audit.createdAt,
      resultHash,
    };
  }

  /**
   * Generate cryptographically secure random float between 0 and 1
   * @param sessionId Optional session identifier
   * @returns Random float and audit information
   */
  async generateRandomFloat(
    sessionId?: string,
    userId?: string,
    tenantId?: string,
  ): Promise<{ value: number; auditId: string; timestamp: Date; resultHash: string }> {
    const startTime = Date.now();

    // Generate 8 bytes of random data for high precision
    const bytes = randomBytes(8);
    const maxInt = BigInt('0xFFFFFFFFFFFFFFFF');
    const randomBigInt = BigInt('0x' + bytes.toString('hex'));

    // Convert to float between 0 and 1
    const result = Number(randomBigInt) / Number(maxInt);

    const executionTime = Date.now() - startTime;
    const resultHash = this.hashResult(result.toString());

    const audit = await this.createAuditLog({
      operation: 'generateRandomFloat',
      requestParams: {},
      resultHash,
      executionTimeMs: executionTime,
      sessionId,
      userId,
      tenantId,
    });

    return {
      value: result,
      auditId: audit.id,
      timestamp: audit.createdAt,
      resultHash,
    };
  }

  /**
   * Generate cryptographically secure random bytes
   * @param length Number of bytes to generate
   * @param sessionId Optional session identifier
   * @returns Random bytes (hex encoded) and audit information
   */
  async generateRandomBytes(
    length: number,
    sessionId?: string,
    tenantId?: string,
  ): Promise<{ value: string; auditId: string; timestamp: Date; resultHash: string }> {
    const startTime = Date.now();

    if (length < 1 || length > 65536) {
      throw new Error('Length must be between 1 and 65536 bytes');
    }

    const bytes = randomBytes(length);
    const result = bytes.toString('hex');

    const executionTime = Date.now() - startTime;
    const resultHash = this.hashResult(result);

    const audit = await this.createAuditLog({
      operation: 'generateRandomBytes',
      requestParams: { length },
      resultHash,
      executionTimeMs: executionTime,
      sessionId,
      tenantId,
    });

    return {
      value: result,
      auditId: audit.id,
      timestamp: audit.createdAt,
      resultHash,
    };
  }

  /**
   * Generate new cryptographic seed from hardware entropy
   * @returns Seed information and audit details
   */
  async generateSeed(
    tenantId?: string,
  ): Promise<{ seed: string; version: string; auditId: string; timestamp: Date }> {
    const startTime = Date.now();

    // Generate 256-bit seed from hardware entropy
    const seed = randomBytes(32).toString('hex');
    const version = this.generateSeedVersion();

    const executionTime = Date.now() - startTime;
    const resultHash = this.hashResult(seed);

    const audit = await this.createAuditLog({
      operation: 'generateSeed',
      requestParams: { seedLength: 256 },
      resultHash,
      executionTimeMs: executionTime,
      tenantId,
    });

    this.seedVersion = version;

    return {
      seed,
      version,
      auditId: audit.id,
      timestamp: audit.createdAt,
    };
  }

  /**
   * Fisher-Yates shuffle algorithm with cryptographic randomness
   * @param array Array to shuffle
   * @param sessionId Optional session identifier
   * @param userId Optional user identifier
   * @returns Shuffled array and audit information
   */
  async shuffleArray<T>(
    array: T[],
    sessionId?: string,
    userId?: string,
    tenantId?: string,
  ): Promise<{ value: T[]; auditId: string; timestamp: Date; resultHash: string }> {
    const startTime = Date.now();

    if (!Array.isArray(array)) {
      throw new Error('Input must be an array');
    }

    // Create a copy to avoid mutating the original
    const result = [...array];
    const n = result.length;

    // Fisher-Yates shuffle with cryptographic randomness
    for (let i = n - 1; i > 0; i--) {
      const j = this.generateUniformInteger(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }

    const executionTime = Date.now() - startTime;
    const resultHash = this.hashResult(JSON.stringify(result));

    const audit = await this.createAuditLog({
      operation: 'shuffleArray',
      requestParams: { arrayLength: array.length },
      resultHash,
      executionTimeMs: executionTime,
      sessionId,
      userId,
      tenantId,
    });

    return {
      value: result,
      auditId: audit.id,
      timestamp: audit.createdAt,
      resultHash,
    };
  }

  /**
   * Generate uniformly distributed random integer using rejection sampling
   * This ensures no modulo bias in the distribution
   * @param max Maximum value (exclusive)
   * @returns Uniformly distributed random integer [0, max)
   */
  private generateUniformInteger(max: number): number {
    // Calculate the number of bytes needed
    const bytesNeeded = Math.ceil(Math.log2(max) / 8);
    const maxValue = Math.pow(256, bytesNeeded);
    const limit = maxValue - (maxValue % max);

    let randomValue: number;

    // Rejection sampling to avoid modulo bias
    do {
      const bytes = randomBytes(bytesNeeded);
      randomValue = 0;
      for (let i = 0; i < bytesNeeded; i++) {
        randomValue = randomValue * 256 + bytes[i];
      }
    } while (randomValue >= limit);

    return randomValue % max;
  }

  /**
   * Create SHA-256 hash of result for verification
   */
  private hashResult(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  /**
   * Generate seed version identifier
   */
  private generateSeedVersion(): string {
    const timestamp = Date.now();
    const random = randomBytes(8).toString('hex');
    return `${timestamp}-${random}`;
  }

  /**
   * Create audit log entry
   */
  private async createAuditLog(params: {
    operation: string;
    requestParams: Record<string, any>;
    resultHash: string;
    executionTimeMs: number;
    sessionId?: string;
    userId?: string;
    tenantId?: string;
  }): Promise<RngAuditLog> {
    const audit = this.auditRepository.create({
      operation: params.operation,
      requestParams: params.requestParams,
      resultHash: params.resultHash,
      entropySource: 'crypto.randomBytes',
      seedVersion: this.seedVersion,
      executionTimeMs: params.executionTimeMs,
      sessionId: params.sessionId,
      userId: params.userId,
      tenantId: params.tenantId,
    });

    return await this.auditRepository.save(audit);
  }

  /**
   * Get audit logs for compliance reporting
   */
  async getAuditLogs(
    limit: number = 100,
    offset: number = 0,
    tenantId?: string,
  ): Promise<RngAuditLog[]> {
    const query = this.auditRepository
      .createQueryBuilder('audit')
      .orderBy('audit.created_at', 'DESC')
      .skip(offset)
      .take(limit);

    if (tenantId) {
      query.where('audit.tenant_id = :tenantId', { tenantId });
    }

    return await query.getMany();
  }
}
