import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue, Process, Processor } from '@nestjs/bull';
import { Job, Queue } from 'bull';
import { HttpService } from '@nestjs/axios';
import { PrismaService } from '../../prisma/prisma.service';

interface PostbackData {
  clickId?: string;
  playerId?: string;
  amount?: number;
  currency?: string;
  transactionId?: string;
  [key: string]: unknown;
}

interface PostbackJob {
  tenantId: string;
  affiliateId: string;
  url: string;
  event: string;
  data: PostbackData;
  attempts: number;
}

@Injectable()
@Processor('postback')
export class PostbackService {
  private readonly logger = new Logger(PostbackService.name);

  constructor(
    private prisma: PrismaService,
    private httpService: HttpService,
    @InjectQueue('postback') private postbackQueue: Queue,
  ) {}

  /**
   * Queue a postback to be sent to affiliate's tracking server
   */
  async sendPostback(tenantId: string, affiliateId: string, event: string, data: PostbackData): Promise<void> {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      this.logger.debug(`Affiliate not found: ${affiliateId}`);
      return;
    }

    const metadata = affiliate.metadata as { postbackUrl?: string } | null;
    const postbackUrl = metadata?.postbackUrl;

    if (!postbackUrl) {
      this.logger.debug(`No postback URL configured for affiliate ${affiliateId}`);
      return;
    }

    // Build postback URL with macros
    const url = this.buildPostbackUrl(postbackUrl, event, data);

    // Queue for async sending
    await this.postbackQueue.add('send', {
      tenantId,
      affiliateId,
      url,
      event,
      data,
      attempts: 0,
    });

    this.logger.log(`Queued postback for affiliate ${affiliateId}: ${event}`);
  }

  /**
   * Build postback URL by replacing macros with actual values
   */
  private buildPostbackUrl(template: string, event: string, data: PostbackData): string {
    const macros: Record<string, string> = {
      '{event}': event,
      '{click_id}': String(data.clickId || ''),
      '{player_id}': String(data.playerId || ''),
      '{amount}': String(data.amount || '0'),
      '{currency}': String(data.currency || 'USD'),
      '{timestamp}': new Date().toISOString(),
      '{transaction_id}': String(data.transactionId || ''),
    };

    let url = template;
    for (const [macro, value] of Object.entries(macros)) {
      url = url.replace(new RegExp(macro.replace(/[{}]/g, '\\$&'), 'g'), encodeURIComponent(value));
    }

    return url;
  }

  /**
   * Process postback job from queue
   */
  @Process('send')
  async processPostback(job: Job<PostbackJob>): Promise<void> {
    const { tenantId, url, affiliateId, event, attempts, data } = job.data;

    try {
      const response = await this.httpService.axiosRef.get(url, {
        timeout: 5000,
        validateStatus: () => true,
      });

      const isSuccess = response.status >= 200 && response.status < 300;

      await this.logPostback(
        tenantId,
        affiliateId,
        event,
        url,
        isSuccess ? 'SUCCESS' : 'FAILED',
        response.status,
        typeof response.data === 'string' ? response.data.slice(0, 500) : JSON.stringify(response.data).slice(0, 500),
        undefined,
        attempts + 1,
      );

      if (!isSuccess) {
        this.logger.warn(`Postback returned non-2xx status for affiliate ${affiliateId}: ${response.status}`);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      await this.logPostback(
        tenantId,
        affiliateId,
        event,
        url,
        'FAILED',
        undefined,
        undefined,
        errorMessage,
        attempts + 1,
      );

      // Retry up to 3 times with exponential backoff
      if (attempts < 3) {
        await this.postbackQueue.add('send', {
          tenantId,
          affiliateId,
          url,
          event,
          data,
          attempts: attempts + 1,
        }, {
          delay: Math.pow(2, attempts) * 60000, // 1min, 2min, 4min
        });

        this.logger.log(`Scheduled retry ${attempts + 1} for postback to affiliate ${affiliateId}`);
      } else {
        this.logger.error(`Postback failed after ${attempts + 1} attempts for affiliate ${affiliateId}`);
      }
    }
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
  async getPostbackLogs(tenantId: string, affiliateId: string, options?: {
    event?: string;
    status?: string;
    limit?: number;
  }) {
    return this.prisma.postbackLog.findMany({
      where: {
        tenantId,
        affiliateId,
        event: options?.event,
        status: options?.status,
      },
      orderBy: { createdAt: 'desc' },
      take: options?.limit || 100,
    });
  }

  /**
   * Get postback statistics for an affiliate
   */
  async getPostbackStats(tenantId: string, affiliateId: string) {
    const [total, success, failed] = await Promise.all([
      this.prisma.postbackLog.count({ where: { tenantId, affiliateId } }),
      this.prisma.postbackLog.count({ where: { tenantId, affiliateId, status: 'SUCCESS' } }),
      this.prisma.postbackLog.count({ where: { tenantId, affiliateId, status: 'FAILED' } }),
    ]);

    return {
      total,
      success,
      failed,
      successRate: total > 0 ? (success / total) * 100 : 0,
    };
  }
}
