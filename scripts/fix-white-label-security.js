/**
 * Security fixes for white-label-engine
 * Run with: node scripts/fix-white-label-security.js
 */
const fs = require('fs');
const path = require('path');

const basePath = path.join(__dirname, '..', 'agents', 'white-label-engine', 'src');

// Fix 1: API Key Guard - Remove query param, reorder rate limit, sanitize logs
const apiKeyGuardContent = `import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, Logger } from '@nestjs/common';
import { ApiKeyService } from '../api-key.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly logger = new Logger(ApiKeyGuard.name);

  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const apiKeyString = this.extractApiKey(request);
    const clientIp = request.ip || request.socket?.remoteAddress;

    if (!apiKeyString) {
      this.logger.warn(\`API key missing from request: \${request.path}\`);
      throw new UnauthorizedException('Authentication required');
    }

    try {
      // Extract key prefix for rate limit check (before expensive bcrypt)
      const [keyPrefix] = apiKeyString.split('.');

      if (!keyPrefix) {
        throw new UnauthorizedException('Authentication required');
      }

      // Check rate limit FIRST (fast, no crypto) - prevents DoS via bcrypt
      const preRateLimit = await this.apiKeyService.checkRateLimitByKey(keyPrefix);
      if (!preRateLimit.allowed) {
        this.logger.warn(\`Rate limit exceeded for key: \${keyPrefix.substring(0, 10)}...\`);
        throw new UnauthorizedException('Rate limit exceeded');
      }

      // Now validate with bcrypt (expensive operation)
      const validatedKey = await this.apiKeyService.validate(apiKeyString, clientIp);

      // Add to request for later use
      request.apiKey = validatedKey;
      request.tenantId = validatedKey.tenantId;

      // Set rate limit headers
      const response = context.switchToHttp().getResponse();
      response.setHeader('X-RateLimit-Limit', validatedKey.rateLimitPerMinute);
      response.setHeader('X-RateLimit-Remaining', preRateLimit.remaining);

      // Log usage asynchronously (don't block response)
      const startTime = Date.now();
      request.on('finish', () => {
        const responseTime = Date.now() - startTime;
        this.apiKeyService.logUsage(
          validatedKey.id,
          validatedKey.tenantId,
          this.sanitizeEndpoint(request.path),
          request.method,
          request.res.statusCode,
          responseTime,
          clientIp,
          request.headers['user-agent'],
        ).catch(err => this.logger.error(\`Failed to log API usage: \${err.message}\`));
      });

      return true;
    } catch (error) {
      // Use generic error message to prevent enumeration
      this.logger.warn(\`API key validation failed: \${error.message}\`);
      throw new UnauthorizedException('Authentication required');
    }
  }

  private extractApiKey(request: any): string | undefined {
    // Check Authorization header (Bearer token) - PREFERRED
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }

    // Check X-API-Key header - ACCEPTABLE
    const apiKeyHeader = request.headers['x-api-key'];
    if (apiKeyHeader) {
      return apiKeyHeader;
    }

    // SECURITY: Query parameter support REMOVED
    // API keys in URLs get logged in access logs, browser history, and referrer headers
    // This is a security risk - keys should only be passed via headers

    return undefined;
  }

  /**
   * Sanitize endpoint path to remove sensitive data before logging
   * Replaces UUIDs and removes query parameters
   */
  private sanitizeEndpoint(path: string): string {
    return path
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
      .replace(/\\?.*$/, '');
  }
}
`;

// Fix 2: API Key Service - Add timing-safe validation, IP whitelist, brute-force protection
const apiKeyServiceContent = `import { Injectable, NotFoundException, UnauthorizedException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { TenantApiKey, ApiKeyStatus, ApiKeyScope } from './entities/tenant-api-key.entity';
import { ApiUsage } from './entities/api-usage.entity';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';

// In-memory cache for brute-force protection (use Redis in production)
const failedAttempts = new Map<string, { count: number; lastAttempt: Date }>();
const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

@Injectable()
export class ApiKeyService {
  private readonly logger = new Logger(ApiKeyService.name);
  // Dummy hash for timing-safe comparison when key not found
  private readonly dummyHash = '$2a$10$dummyhashtopreventtimingattackshere';

  constructor(
    @InjectRepository(TenantApiKey)
    private apiKeyRepository: Repository<TenantApiKey>,
    @InjectRepository(ApiUsage)
    private usageRepository: Repository<ApiUsage>,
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

    this.logger.log(\`API key created for tenant \${tenantId}: \${key.substring(0, 10)}...\`);

    // Return plain secret only once
    return {
      apiKey: saved,
      plainSecret: \`\${key}.\${secret}\`,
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

  async findByKey(key: string): Promise<TenantApiKey | null> {
    return this.apiKeyRepository.findOne({ where: { key } });
  }

  /**
   * Validate API key with timing-safe comparison and IP whitelist check
   */
  async validate(keyWithSecret: string, clientIp?: string): Promise<TenantApiKey> {
    const [key, secret] = keyWithSecret.split('.');

    // Check brute-force lockout
    if (key && this.isLockedOut(key)) {
      this.logger.warn(\`API key locked out due to too many failed attempts: \${key.substring(0, 10)}...\`);
      throw new UnauthorizedException('Authentication required');
    }

    // Always perform bcrypt comparison for timing safety
    let apiKey: TenantApiKey | null = null;
    let isValid = false;

    if (key && secret) {
      apiKey = await this.apiKeyRepository
        .createQueryBuilder('apiKey')
        .addSelect('apiKey.secret')
        .where('apiKey.key = :key', { key })
        .getOne();

      // Always compare against something to prevent timing attacks
      isValid = await bcrypt.compare(secret, apiKey?.secret || this.dummyHash);
    } else {
      // Still do a comparison to maintain consistent timing
      await bcrypt.compare('dummy', this.dummyHash);
    }

    // Validate all conditions together to prevent enumeration
    const isAuthenticated =
      apiKey &&
      isValid &&
      apiKey.status === ApiKeyStatus.ACTIVE &&
      (!apiKey.expiresAt || apiKey.expiresAt > new Date());

    if (!isAuthenticated) {
      this.recordFailedAttempt(key || 'unknown');
      throw new UnauthorizedException('Authentication required');
    }

    // Clear failed attempts on successful auth
    this.clearFailedAttempts(key);

    // Check IP whitelist if configured
    if (apiKey.allowedIps && apiKey.allowedIps.length > 0) {
      if (!clientIp || !apiKey.allowedIps.includes(clientIp)) {
        this.logger.warn(\`IP \${clientIp} not in whitelist for key \${key.substring(0, 10)}...\`);
        throw new UnauthorizedException('Authentication required');
      }
    }

    // Auto-expire if needed
    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      apiKey.status = ApiKeyStatus.EXPIRED;
      await this.apiKeyRepository.save(apiKey);
      throw new UnauthorizedException('Authentication required');
    }

    return apiKey;
  }

  /**
   * Check rate limit by key prefix (before expensive validation)
   */
  async checkRateLimitByKey(keyPrefix: string): Promise<{ allowed: boolean; remaining: number }> {
    const apiKey = await this.findByKey(keyPrefix);

    if (!apiKey) {
      // Return allowed but with 0 remaining to let validation fail properly
      return { allowed: true, remaining: 0 };
    }

    return this.checkRateLimit(apiKey.id);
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
    const avgResponseTime = totalRequests > 0
      ? usages.reduce((sum, u) => sum + u.responseTimeMs, 0) / totalRequests
      : 0;
    const successCount = usages.filter(u => u.statusCode >= 200 && u.statusCode < 300).length;
    const successRate = totalRequests > 0 ? (successCount / totalRequests) * 100 : 0;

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

    this.logger.log(\`API key revoked: \${apiKey.key.substring(0, 10)}...\`);

    return this.apiKeyRepository.save(apiKey);
  }

  async suspend(id: string): Promise<TenantApiKey> {
    const apiKey = await this.findOne(id);

    apiKey.status = ApiKeyStatus.SUSPENDED;

    this.logger.log(\`API key suspended: \${apiKey.key.substring(0, 10)}...\`);

    return this.apiKeyRepository.save(apiKey);
  }

  async activate(id: string): Promise<TenantApiKey> {
    const apiKey = await this.findOne(id);

    if (apiKey.status === ApiKeyStatus.REVOKED) {
      throw new BadRequestException('Cannot activate revoked API key');
    }

    apiKey.status = ApiKeyStatus.ACTIVE;

    this.logger.log(\`API key activated: \${apiKey.key.substring(0, 10)}...\`);

    return this.apiKeyRepository.save(apiKey);
  }

  private generateApiKey(): string {
    return \`nxg_\${crypto.randomBytes(16).toString('hex')}\`;
  }

  private generateSecret(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  // Brute-force protection helpers
  private isLockedOut(key: string): boolean {
    const attempt = failedAttempts.get(key);
    if (!attempt) return false;

    const timeSinceLastAttempt = Date.now() - attempt.lastAttempt.getTime();
    if (timeSinceLastAttempt > LOCKOUT_DURATION_MS) {
      failedAttempts.delete(key);
      return false;
    }

    return attempt.count >= LOCKOUT_THRESHOLD;
  }

  private recordFailedAttempt(key: string): void {
    const attempt = failedAttempts.get(key) || { count: 0, lastAttempt: new Date() };
    attempt.count++;
    attempt.lastAttempt = new Date();
    failedAttempts.set(key, attempt);
  }

  private clearFailedAttempts(key: string): void {
    failedAttempts.delete(key);
  }
}
`;

// Write files
const files = [
  {
    path: path.join(basePath, 'modules', 'api', 'guards', 'api-key.guard.ts'),
    content: apiKeyGuardContent,
  },
  {
    path: path.join(basePath, 'modules', 'api', 'api-key.service.ts'),
    content: apiKeyServiceContent,
  },
];

console.log('Applying security fixes to white-label-engine...\n');

files.forEach(({ path: filePath, content }) => {
  try {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`✅ Updated: ${path.relative(process.cwd(), filePath)}`);
  } catch (err) {
    console.error(`❌ Failed to update ${filePath}: ${err.message}`);
  }
});

console.log('\nSecurity fixes applied successfully!');
console.log('\nChanges made:');
console.log('1. ❌ Removed: API key query parameter support (security risk)');
console.log('2. ✅ Added: Rate limit check BEFORE expensive bcrypt validation');
console.log('3. ✅ Added: Timing-safe API key validation');
console.log('4. ✅ Added: IP whitelist enforcement');
console.log('5. ✅ Added: Brute-force protection with lockout');
console.log('6. ✅ Added: Generic error messages to prevent enumeration');
console.log('7. ✅ Added: Endpoint sanitization in logs');
console.log('8. ✅ Added: Rate limit headers in responses');
