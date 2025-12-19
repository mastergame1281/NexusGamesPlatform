import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { HttpService } from '@nestjs/axios';
import { PrismaService } from '../../../prisma/prisma.service';
import { PostbackConfig, PostbackData, PostbackEvent, PostbackResponse } from '../entities/postback-config.entity';
import * as crypto from 'crypto';
import { firstValueFrom } from 'rxjs';
import { isUrlSafe, maskSecret } from '../utils/url-security.util';

interface PostbackJob {
  tenantId: string;
  affiliateId: string;
  config: PostbackConfig;
  data: PostbackData;
  attempt: number;
}

@Injectable()
export class PostbackSenderService {
  private readonly logger = new Logger(PostbackSenderService.name);

  constructor(
    private prisma: PrismaService,
    private httpService: HttpService,
    @InjectQueue('postback') private postbackQueue: Queue,
  ) {}

  /**
   * Queue a postback to be sent to affiliate's tracking server
   */
  async queuePostback(
    tenantId: string,
    affiliateId: string,
    event: PostbackEvent,
    data: Partial<PostbackData>,
  ): Promise<void> {
    // Get affiliate with postback config
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      this.logger.debug(`Affiliate not found: ${affiliateId}`);
      return;
    }

    // Extract postback config from metadata
    // WARNING: Postback configuration contains secrets (tokens, HMAC keys) stored in database JSON.
    // TODO: Migrate secrets to secure storage (e.g., AWS Secrets Manager, HashiCorp Vault)
    // For now, ensure secrets are NEVER logged - use maskSecret() utility for any logging
    const metadata = affiliate.metadata as { postbackConfig?: PostbackConfig } | null;
    const config = metadata?.postbackConfig;

    if (!config || !config.enabled) {
      this.logger.debug(`Postback not enabled for affiliate ${affiliateId}`);
      return;
    }

    // Check if this event is configured
    if (!config.events.includes(event)) {
      this.logger.debug(`Event ${event} not configured for affiliate ${affiliateId}`);
      return;
    }

    // Build complete postback data
    const postbackData: PostbackData = {
      affiliateId,
      affiliateCode: affiliate.code,
      event,
      timestamp: new Date(),
      ...data,
    } as PostbackData;

    // Queue for async sending
    await this.postbackQueue.add(
      'send',
      {
        tenantId,
        affiliateId,
        config,
        data: postbackData,
        attempt: 0,
      } as PostbackJob,
      {
        attempts: 1, // Bull attempts, we handle retries manually
        removeOnComplete: true,
        removeOnFail: false,
      },
    );

    this.logger.log(`Queued postback for affiliate ${affiliateId}: ${event}`);
  }

  /**
   * Process postback job from queue
   */
  async processPostback(job: PostbackJob): Promise<PostbackResponse> {
    const { tenantId, affiliateId, config, data, attempt } = job;
    const startTime = Date.now();

    try {
      // Build URL with macros
      const url = this.buildPostbackUrl(config, data);

      // Build headers with security
      const headers = this.buildHeaders(config, data);

      // Build request body for POST
      const body = config.method === 'POST' ? this.buildRequestBody(config, data) : undefined;

      // Send request
      const response = await this.sendRequest(config.method, url, headers, body);

      const duration = Date.now() - startTime;
      const isSuccess = response.status >= 200 && response.status < 300;

      // Log success
      await this.logPostback(
        tenantId,
        affiliateId,
        data.event,
        url,
        isSuccess ? 'SUCCESS' : 'FAILED',
        response.status,
        typeof response.data === 'string' ? response.data.slice(0, 500) : JSON.stringify(response.data).slice(0, 500),
        undefined,
        attempt + 1,
        duration,
      );

      if (!isSuccess) {
        this.logger.warn(
          `Postback returned non-2xx status for affiliate ${affiliateId}: ${response.status}`,
        );
        await this.scheduleRetry(job);
      }

      return {
        success: isSuccess,
        statusCode: response.status,
        response: response.data,
        attemptNumber: attempt + 1,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      await this.logPostback(
        tenantId,
        affiliateId,
        data.event,
        config.url,
        'FAILED',
        undefined,
        undefined,
        errorMessage,
        attempt + 1,
        duration,
      );

      // Schedule retry
      const nextRetryAt = await this.scheduleRetry(job);

      return {
        success: false,
        error: errorMessage,
        attemptNumber: attempt + 1,
        nextRetryAt,
      };
    }
  }

  /**
   * Build postback URL by replacing macros with actual values
   * SECURITY: Validates URL to prevent SSRF attacks
   */
  private buildPostbackUrl(config: PostbackConfig, data: PostbackData): string {
    const macros: Record<string, string> = {
      '{event}': data.event,
      '{affiliate_id}': data.affiliateId,
      '{affiliate_code}': data.affiliateCode,
      '{player_id}': data.playerId || '',
      '{click_id}': data.clickId || '',
      '{amount}': data.amount?.toString() || '0',
      '{currency}': data.currency || 'USD',
      '{transaction_id}': data.transactionId || '',
      '{timestamp}': data.timestamp.toISOString(),
      '{unix_timestamp}': Math.floor(data.timestamp.getTime() / 1000).toString(),
    };

    // Apply custom parameters if defined
    let url = config.url;
    for (const [key, value] of Object.entries(config.parameters || {})) {
      const macro = value;
      const actualValue = macros[macro] || macro;
      url = url.replace(`{${key}}`, encodeURIComponent(actualValue));
    }

    // Replace any remaining macros in base URL
    for (const [macro, value] of Object.entries(macros)) {
      url = url.replace(new RegExp(macro.replace(/[{}]/g, '\\$&'), 'g'), encodeURIComponent(value));
    }

    // SECURITY: Validate URL to prevent SSRF attacks
    // Block private IPs, localhost, internal domains
    if (!isUrlSafe(url)) {
      throw new Error(`Postback URL failed security validation: ${url}`);
    }

    return url;
  }

  /**
   * Build request headers with security
   * SECURITY: Never log the actual secret/token values - use maskSecret() for logging
   */
  private buildHeaders(config: PostbackConfig, data: PostbackData): Record<string, string> {
    const headers: Record<string, string> = {
      'User-Agent': 'NexusGames-Postback/1.0',
      'Content-Type': config.method === 'POST' ? 'application/json' : 'text/plain',
      ...config.headers,
    };

    // Add security headers
    // WARNING: Secrets should be migrated to secure storage (AWS Secrets Manager, Vault, etc.)
    if (config.securityConfig) {
      switch (config.securityConfig.type) {
        case 'signature':
          if (config.securityConfig.secret) {
            const signature = this.generateSignature(data, config.securityConfig.secret);
            headers['X-Postback-Signature'] = signature;
            // Log masked secret for debugging (never log actual secret)
            this.logger.debug(`Using HMAC signature with secret: ${maskSecret(config.securityConfig.secret)}`);
          }
          break;
        case 'token':
          if (config.securityConfig.token) {
            headers['Authorization'] = `Bearer ${config.securityConfig.token}`;
            // Log masked token for debugging (never log actual token)
            this.logger.debug(`Using bearer token: ${maskSecret(config.securityConfig.token)}`);
          }
          break;
      }
    }

    return headers;
  }

  /**
   * Generate HMAC signature for postback data
   */
  private generateSignature(data: PostbackData, secret: string): string {
    const payload = JSON.stringify({
      event: data.event,
      affiliateId: data.affiliateId,
      playerId: data.playerId,
      amount: data.amount,
      timestamp: data.timestamp.toISOString(),
    });

    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  }

  /**
   * Build request body for POST requests
   */
  private buildRequestBody(config: PostbackConfig, data: PostbackData): any {
    return {
      event: data.event,
      affiliate_id: data.affiliateId,
      affiliate_code: data.affiliateCode,
      player_id: data.playerId,
      click_id: data.clickId,
      amount: data.amount,
      currency: data.currency,
      transaction_id: data.transactionId,
      timestamp: data.timestamp.toISOString(),
      metadata: data.metadata,
    };
  }

  /**
   * Send HTTP request
   */
  private async sendRequest(
    method: 'GET' | 'POST',
    url: string,
    headers: Record<string, string>,
    body?: any,
  ): Promise<any> {
    const config = {
      headers,
      timeout: 10000,
      validateStatus: () => true, // Don't throw on non-2xx
    };

    if (method === 'GET') {
      return firstValueFrom(this.httpService.get(url, config));
    } else {
      return firstValueFrom(this.httpService.post(url, body, config));
    }
  }

  /**
   * Schedule retry with exponential backoff
   */
  private async scheduleRetry(job: PostbackJob): Promise<Date | undefined> {
    const { config, attempt } = job;
    const retryConfig = config.retryConfig || {
      maxAttempts: 3,
      backoffMultiplier: 2,
      initialDelay: 60000,
      maxDelay: 3600000,
    };

    if (attempt + 1 >= retryConfig.maxAttempts) {
      this.logger.error(
        `Postback failed after ${attempt + 1} attempts for affiliate ${job.affiliateId}`,
      );
      return undefined;
    }

    // Calculate delay with exponential backoff
    const delay = Math.min(
      retryConfig.initialDelay * Math.pow(retryConfig.backoffMultiplier, attempt),
      retryConfig.maxDelay,
    );

    const nextRetryAt = new Date(Date.now() + delay);

    await this.postbackQueue.add(
      'send',
      {
        ...job,
        attempt: attempt + 1,
      } as PostbackJob,
      {
        delay,
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: false,
      },
    );

    this.logger.log(
      `Scheduled retry ${attempt + 2} for postback to affiliate ${job.affiliateId} at ${nextRetryAt.toISOString()}`,
    );

    return nextRetryAt;
  }

  /**
   * Log postback attempt to database
   */
  private async logPostback(
    tenantId: string,
    affiliateId: string,
    event: string,
    url: string,
    status: string,
    statusCode?: number,
    response?: string,
    errorMessage?: string,
    attempts: number = 1,
    duration?: number,
  ): Promise<void> {
    try {
      await this.prisma.postbackLog.create({
        data: {
          tenantId,
          affiliateId,
          event,
          url,
          status,
          statusCode,
          response,
          errorMessage,
          attempts,
        },
      });
    } catch (error) {
      this.logger.error('Failed to log postback', error);
    }
  }

  /**
   * Get postback logs for an affiliate
   */
  async getPostbackLogs(
    tenantId: string,
    affiliateId: string,
    options?: {
      event?: string;
      status?: string;
      startDate?: Date;
      endDate?: Date;
      limit?: number;
      offset?: number;
    },
  ) {
    const where: any = {
      tenantId,
      affiliateId,
    };

    if (options?.event) {
      where.event = options.event;
    }

    if (options?.status) {
      where.status = options.status;
    }

    if (options?.startDate || options?.endDate) {
      where.createdAt = {};
      if (options.startDate) {
        where.createdAt.gte = options.startDate;
      }
      if (options.endDate) {
        where.createdAt.lte = options.endDate;
      }
    }

    return this.prisma.postbackLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: options?.limit || 100,
      skip: options?.offset || 0,
    });
  }

  /**
   * Get postback statistics for an affiliate
   */
  async getPostbackStats(tenantId: string, affiliateId: string) {
    const [total, success, failed, pending, eventStats] = await Promise.all([
      this.prisma.postbackLog.count({ where: { tenantId, affiliateId } }),
      this.prisma.postbackLog.count({ where: { tenantId, affiliateId, status: 'SUCCESS' } }),
      this.prisma.postbackLog.count({ where: { tenantId, affiliateId, status: 'FAILED' } }),
      this.prisma.postbackLog.count({ where: { tenantId, affiliateId, status: 'PENDING' } }),
      this.getEventBreakdown(tenantId, affiliateId),
    ]);

    const [lastSuccess, lastFailed] = await Promise.all([
      this.prisma.postbackLog.findFirst({
        where: { tenantId, affiliateId, status: 'SUCCESS' },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
      this.prisma.postbackLog.findFirst({
        where: { tenantId, affiliateId, status: 'FAILED' },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);

    return {
      total,
      success,
      failed,
      pending,
      successRate: total > 0 ? (success / total) * 100 : 0,
      eventBreakdown: eventStats,
      lastSuccessfulPostback: lastSuccess?.createdAt,
      lastFailedPostback: lastFailed?.createdAt,
    };
  }

  /**
   * Get event breakdown statistics
   */
  private async getEventBreakdown(tenantId: string, affiliateId: string): Promise<Record<string, number>> {
    const logs = await this.prisma.postbackLog.groupBy({
      by: ['event'],
      where: { tenantId, affiliateId },
      _count: { event: true },
    });

    const breakdown: Record<string, number> = {};
    for (const log of logs) {
      breakdown[log.event] = log._count.event;
    }

    return breakdown;
  }

  /**
   * Test postback configuration
   */
  async testPostback(
    tenantId: string,
    affiliateId: string,
    event: PostbackEvent,
    testData?: Partial<PostbackData>,
  ): Promise<PostbackResponse> {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new Error('Affiliate not found');
    }

    const metadata = affiliate.metadata as { postbackConfig?: PostbackConfig } | null;
    const config = metadata?.postbackConfig;

    if (!config) {
      throw new Error('Postback config not found');
    }

    // Build test data
    const data: PostbackData = {
      affiliateId,
      affiliateCode: affiliate.code,
      playerId: testData?.playerId || 'TEST_PLAYER_123',
      clickId: testData?.clickId || 'TEST_CLICK_123',
      event,
      amount: testData?.amount || 100,
      currency: testData?.currency || 'USD',
      transactionId: testData?.transactionId || 'TEST_TXN_123',
      timestamp: new Date(),
      metadata: { test: true, ...testData?.metadata },
    };

    // Process immediately without queuing
    return this.processPostback({
      tenantId,
      affiliateId,
      config,
      data,
      attempt: 0,
    });
  }
}
