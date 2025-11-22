import { Injectable, NotFoundException, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { TenantApiKey, ApiKeyStatus, ApiKeyScope } from './entities/tenant-api-key.entity';
import { ApiUsage } from './entities/api-usage.entity';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class ApiKeyService {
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

  async validate(keyWithSecret: string): Promise<TenantApiKey> {
    const [key, secret] = keyWithSecret.split('.');

    if (!key || !secret) {
      throw new UnauthorizedException('Invalid API key format');
    }

    const apiKey = await this.apiKeyRepository
      .createQueryBuilder('apiKey')
      .addSelect('apiKey.secret')
      .where('apiKey.key = :key', { key })
      .getOne();

    if (!apiKey) {
      throw new UnauthorizedException('Invalid API key');
    }

    if (apiKey.status !== ApiKeyStatus.ACTIVE) {
      throw new UnauthorizedException('API key is not active');
    }

    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      apiKey.status = ApiKeyStatus.EXPIRED;
      await this.apiKeyRepository.save(apiKey);
      throw new UnauthorizedException('API key has expired');
    }

    const isValid = await bcrypt.compare(secret, apiKey.secret);

    if (!isValid) {
      throw new UnauthorizedException('Invalid API key');
    }

    return apiKey;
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
