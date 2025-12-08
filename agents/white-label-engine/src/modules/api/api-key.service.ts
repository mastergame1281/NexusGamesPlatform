import { Injectable, NotFoundException, UnauthorizedException, BadRequestException, Logger, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { TenantApiKey, ApiKeyStatus, ApiKeyScope } from './entities/tenant-api-key.entity';
import { ApiUsage } from './entities/api-usage.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';

// Dummy hash for timing-safe comparison when key not found
const DUMMY_HASH = '$2a$10$dummyhashtopreventtimingattacks.dummy';

@Injectable()
export class ApiKeyService {
  private readonly logger = new Logger(ApiKeyService.name);

  constructor(
    @InjectRepository(TenantApiKey)
    private apiKeyRepository: Repository<TenantApiKey>,
    @InjectRepository(ApiUsage)
    private usageRepository: Repository<ApiUsage>,
    @Inject(CACHE_MANAGER)
    private cacheManager: Cache,
  ) {}

  async create(
    tenantId: string,
    name: string,
    scope: ApiKeyScope = ApiKeyScope.READ,
    permissions?: any,
  ): Promise<{ apiKey: TenantApiKey; plainSecret: string }> {
    const key = this.generateApiKey();
    const secret = this.generateSecret();
    const hashedSecret = await bcrypt.hash(secret, 10);

    const apiKey = this.apiKeyRepository.create({
      tenantId,
      key,
      secret: hashedSecret,
      name,
      scope,
      status: ApiKeyStatus.ACTIVE,
      permissions: permissions || {
        endpoints: ['*'],
        methods: scope === ApiKeyScope.READ ? ['GET'] : ['GET', 'POST', 'PUT', 'DELETE'],
        resources: ['*'],
      },
    });

    const saved = await this.apiKeyRepository.save(apiKey);

    // Return plain secret only once
    return {
      apiKey: saved,
      plainSecret: `${key}.${secret}`,
    };
  }

  async findByTenantId(tenantId: string): Promise<TenantApiKey[]> {
    return this.apiKeyRepository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<TenantApiKey> {
    const apiKey = await this.apiKeyRepository.findOne({ where: { id } });

    if (!apiKey) {
      throw new NotFoundException('API key not found');
    }

    return apiKey;
  }

  async findByKey(key: string): Promise<TenantApiKey> {
    const apiKey = await this.apiKeyRepository.findOne({ where: { key } });

    if (!apiKey) {
      throw new NotFoundException('API key not found');
    }

    return apiKey;
  }

  /**
   * Validate API key with timing-safe comparison, IP whitelist, and brute-force protection
   * @param keyWithSecret - Full API key in format "key.secret"
   * @param clientIp - Optional client IP for whitelist validation
   */
  async validate(keyWithSecret: string, clientIp?: string): Promise<TenantApiKey> {
    const [key, secret] = keyWithSecret.split('.');

    if (!key || !secret) {
      // Add fake timing to match successful validation path
      await bcrypt.compare('fake', DUMMY_HASH);
      throw new UnauthorizedException('Invalid API key');
    }

    // Check brute-force lockout FIRST
    const lockoutKey = `api_key_lockout:${key}`;
    const failedAttempts = await this.cacheManager.get<number>(lockoutKey);
    if (failedAttempts && failedAttempts >= 5) {
      this.logger.warn(`API key locked out due to failed attempts: ${key.substring(0, 8)}...`);
      // Still perform comparison to prevent timing attack
      await bcrypt.compare('fake', DUMMY_HASH);
      throw new UnauthorizedException('Invalid API key');
    }

    const apiKey = await this.apiKeyRepository
      .createQueryBuilder('apiKey')
      .addSelect('apiKey.secret')
      .where('apiKey.key = :key', { key })
      .getOne();

    // TIMING-SAFE: Always perform bcrypt comparison even if key not found
    const isValid = await bcrypt.compare(secret, apiKey?.secret || DUMMY_HASH);

    // Now check all conditions - use generic error for all failures
    if (!apiKey || !isValid) {
      await this.incrementFailedAttempts(lockoutKey);
      throw new UnauthorizedException('Invalid API key');
    }

    if (apiKey.status !== ApiKeyStatus.ACTIVE) {
      throw new UnauthorizedException('Invalid API key');
    }

    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      apiKey.status = ApiKeyStatus.EXPIRED;
      await this.apiKeyRepository.save(apiKey);
      throw new UnauthorizedException('Invalid API key');
    }

    // Check IP whitelist if configured
    if (apiKey.allowedIps && apiKey.allowedIps.length > 0) {
      if (!clientIp || !this.isIpAllowed(clientIp, apiKey.allowedIps)) {
        this.logger.warn(`IP ${clientIp} not in whitelist for key: ${key.substring(0, 8)}...`);
        throw new UnauthorizedException('Invalid API key');
      }
    }

    // Clear failed attempts on successful validation
    await this.cacheManager.del(lockoutKey);

    return apiKey;
  }

  /**
   * Increment failed authentication attempts for brute-force protection
   */
  private async incrementFailedAttempts(lockoutKey: string): Promise<void> {
    const current = await this.cacheManager.get<number>(lockoutKey) || 0;
    // 15 minute lockout TTL
    await this.cacheManager.set(lockoutKey, current + 1, 900000);
  }

  /**
   * Check if client IP is in the allowed IPs list (supports CIDR notation)
   */
  private isIpAllowed(clientIp: string, allowedIps: string[]): boolean {
    return allowedIps.some(allowedIp => {
      if (allowedIp.includes('/')) {
        // CIDR notation - simple check (for full support, use a library like ip-cidr)
        const [network, bits] = allowedIp.split('/');
        return clientIp.startsWith(network.split('.').slice(0, parseInt(bits) / 8).join('.'));
      }
      return allowedIp === clientIp;
    });
  }

  async checkRateLimit(apiKeyId: string): Promise<{ allowed: boolean; remaining: number }> {
    const apiKey = await this.findOne(apiKeyId);

    const now = new Date();
    const oneMinuteAgo = new Date(now.getTime() - 60000);
    const oneHourAgo = new Date(now.getTime() - 3600000);
    const oneDayAgo = new Date(now.getTime() - 86400000);

    const [minuteCount, hourCount, dayCount] = await Promise.all([
      this.usageRepository.count({
        where: {
          apiKeyId,
          createdAt: MoreThan(oneMinuteAgo),
        },
      }),
      this.usageRepository.count({
        where: {
          apiKeyId,
          createdAt: MoreThan(oneHourAgo),
        },
      }),
      this.usageRepository.count({
        where: {
          apiKeyId,
          createdAt: MoreThan(oneDayAgo),
        },
      }),
    ]);

    if (minuteCount >= apiKey.rateLimitPerMinute) {
      return { allowed: false, remaining: 0 };
    }

    if (hourCount >= apiKey.rateLimitPerHour) {
      return { allowed: false, remaining: 0 };
    }

    if (dayCount >= apiKey.rateLimitPerDay) {
      return { allowed: false, remaining: 0 };
    }

    return {
      allowed: true,
      remaining: Math.min(
        apiKey.rateLimitPerMinute - minuteCount,
        apiKey.rateLimitPerHour - hourCount,
        apiKey.rateLimitPerDay - dayCount,
      ),
    };
  }

  /**
   * Check rate limit by key (without secret) - used before validation
   * This prevents expensive bcrypt operations when rate limited
   */
  async checkRateLimitByKey(key: string): Promise<{ allowed: boolean; remaining: number }> {
    // Look up API key by key (not id) to check rate limit before validation
    const apiKey = await this.apiKeyRepository.findOne({ where: { key } });

    if (!apiKey) {
      // Key doesn't exist - allow through, validation will fail later
      return { allowed: true, remaining: 0 };
    }

    const now = new Date();
    const oneMinuteAgo = new Date(now.getTime() - 60000);

    // Quick check - just minute count for pre-validation
    const minuteCount = await this.usageRepository.count({
      where: {
        apiKeyId: apiKey.id,
        createdAt: MoreThan(oneMinuteAgo),
      },
    });

    if (minuteCount >= apiKey.rateLimitPerMinute) {
      return { allowed: false, remaining: 0 };
    }

    return {
      allowed: true,
      remaining: apiKey.rateLimitPerMinute - minuteCount,
    };
  }

  async logUsage(
    apiKeyId: string,
    tenantId: string,
    endpoint: string,
    method: string,
    statusCode: number,
    responseTimeMs: number,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    const usage = this.usageRepository.create({
      apiKeyId,
      tenantId,
      endpoint,
      method,
      statusCode,
      responseTimeMs,
      ipAddress,
      userAgent,
    });

    await this.usageRepository.save(usage);

    // Update API key last used
    await this.apiKeyRepository.update(apiKeyId, {
      lastUsedAt: new Date(),
      lastUsedIp: ipAddress,
      totalRequests: () => 'total_requests + 1',
    });
  }

  async getUsageStats(
    tenantId: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<{
    totalRequests: number;
    avgResponseTime: number;
    successRate: number;
    byEndpoint: Record<string, number>;
    byDate: Record<string, number>;
  }> {
    const query = this.usageRepository
      .createQueryBuilder('usage')
      .where('usage.tenantId = :tenantId', { tenantId });

    if (startDate) {
      query.andWhere('usage.createdAt >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('usage.createdAt <= :endDate', { endDate });
    }

    const usages = await query.getMany();

    const totalRequests = usages.length;
    const avgResponseTime = usages.reduce((sum, u) => sum + u.responseTimeMs, 0) / totalRequests;
    const successCount = usages.filter(u => u.statusCode >= 200 && u.statusCode < 300).length;
    const successRate = (successCount / totalRequests) * 100;

    const byEndpoint = usages.reduce((acc, u) => {
      acc[u.endpoint] = (acc[u.endpoint] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byDate = usages.reduce((acc, u) => {
      const date = u.createdAt.toISOString().split('T')[0];
      acc[date] = (acc[date] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return {
      totalRequests,
      avgResponseTime,
      successRate,
      byEndpoint,
      byDate,
    };
  }

  async revoke(id: string): Promise<TenantApiKey> {
    const apiKey = await this.findOne(id);

    apiKey.status = ApiKeyStatus.REVOKED;
    apiKey.revokedAt = new Date();

    return this.apiKeyRepository.save(apiKey);
  }

  async suspend(id: string): Promise<TenantApiKey> {
    const apiKey = await this.findOne(id);

    apiKey.status = ApiKeyStatus.SUSPENDED;

    return this.apiKeyRepository.save(apiKey);
  }

  async activate(id: string): Promise<TenantApiKey> {
    const apiKey = await this.findOne(id);

    if (apiKey.status === ApiKeyStatus.REVOKED) {
      throw new BadRequestException('Cannot activate revoked API key');
    }

    apiKey.status = ApiKeyStatus.ACTIVE;

    return this.apiKeyRepository.save(apiKey);
  }

  private generateApiKey(): string {
    return `nxg_${crypto.randomBytes(16).toString('hex')}`;
  }

  private generateSecret(): string {
    return crypto.randomBytes(32).toString('hex');
  }
}
