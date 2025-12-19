import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantWebhook, WebhookEvent, WebhookStatus } from './entities/tenant-webhook.entity';
import * as crypto from 'crypto';

export interface CreateWebhookDto {
  name: string;
  url: string;
  events: WebhookEvent[];
  secret?: string;
  headers?: Record<string, string>;
  retryAttempts?: number;
  timeoutMs?: number;
}

export interface UpdateWebhookDto {
  name?: string;
  url?: string;
  events?: WebhookEvent[];
  secret?: string;
  headers?: Record<string, string>;
  retryAttempts?: number;
  timeoutMs?: number;
  status?: WebhookStatus;
}

export interface WebhookTestResult {
  success: boolean;
  statusCode?: number;
  responseTime?: number;
  error?: string;
}

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    @InjectRepository(TenantWebhook)
    private readonly webhookRepository: Repository<TenantWebhook>,
  ) {}

  async create(tenantId: string, dto: CreateWebhookDto): Promise<TenantWebhook> {
    // Validate URL
    try {
      new URL(dto.url);
    } catch {
      throw new BadRequestException('Invalid webhook URL');
    }

    // Validate events
    const validEvents = Object.values(WebhookEvent);
    for (const event of dto.events) {
      if (!validEvents.includes(event)) {
        throw new BadRequestException(`Invalid event: ${event}`);
      }
    }

    // Generate secret if not provided
    const secret = dto.secret || crypto.randomBytes(32).toString('hex');

    const webhook = this.webhookRepository.create({
      tenantId,
      name: dto.name,
      url: dto.url,
      events: dto.events,
      secret,
      headers: dto.headers || {},
      retryAttempts: dto.retryAttempts ?? 3,
      timeoutMs: dto.timeoutMs ?? 30000,
      status: WebhookStatus.ACTIVE,
    });

    return this.webhookRepository.save(webhook);
  }

  async findByTenantId(tenantId: string): Promise<TenantWebhook[]> {
    return this.webhookRepository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(tenantId: string, webhookId: string): Promise<TenantWebhook> {
    const webhook = await this.webhookRepository.findOne({
      where: { id: webhookId, tenantId },
    });

    if (!webhook) {
      throw new NotFoundException('Webhook not found');
    }

    return webhook;
  }

  async update(tenantId: string, webhookId: string, dto: UpdateWebhookDto): Promise<TenantWebhook> {
    const webhook = await this.findOne(tenantId, webhookId);

    // Validate URL if provided
    if (dto.url) {
      try {
        new URL(dto.url);
      } catch {
        throw new BadRequestException('Invalid webhook URL');
      }
    }

    // Validate events if provided
    if (dto.events) {
      const validEvents = Object.values(WebhookEvent);
      for (const event of dto.events) {
        if (!validEvents.includes(event)) {
          throw new BadRequestException(`Invalid event: ${event}`);
        }
      }
    }

    Object.assign(webhook, dto);
    return this.webhookRepository.save(webhook);
  }

  async delete(tenantId: string, webhookId: string): Promise<void> {
    const webhook = await this.findOne(tenantId, webhookId);
    await this.webhookRepository.remove(webhook);
  }

  async setStatus(tenantId: string, webhookId: string, status: WebhookStatus): Promise<TenantWebhook> {
    const webhook = await this.findOne(tenantId, webhookId);
    webhook.status = status;
    return this.webhookRepository.save(webhook);
  }

  async regenerateSecret(tenantId: string, webhookId: string): Promise<{ secret: string }> {
    const webhook = await this.findOne(tenantId, webhookId);
    webhook.secret = crypto.randomBytes(32).toString('hex');
    await this.webhookRepository.save(webhook);
    return { secret: webhook.secret };
  }

  async test(tenantId: string, webhookId: string): Promise<WebhookTestResult> {
    const webhook = await this.findOne(tenantId, webhookId);

    const testPayload = {
      event: 'webhook.test',
      timestamp: new Date().toISOString(),
      tenantId,
      data: {
        message: 'This is a test webhook payload',
        webhookId: webhook.id,
      },
    };

    const signature = this.generateSignature(testPayload, webhook.secret);

    try {
      const startTime = Date.now();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), webhook.timeoutMs);

      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Signature': signature,
          'X-Webhook-Event': 'webhook.test',
          'X-Webhook-Timestamp': testPayload.timestamp,
          ...webhook.headers,
        },
        body: JSON.stringify(testPayload),
        signal: controller.signal,
      });

      clearTimeout(timeout);
      const responseTime = Date.now() - startTime;

      if (response.ok) {
        return {
          success: true,
          statusCode: response.status,
          responseTime,
        };
      } else {
        return {
          success: false,
          statusCode: response.status,
          responseTime,
          error: `HTTP ${response.status}: ${response.statusText}`,
        };
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return {
          success: false,
          error: 'Request timed out',
        };
      }
      return {
        success: false,
        error: error.message || 'Connection failed',
      };
    }
  }

  async getDeliveryLogs(tenantId: string, webhookId: string, limit: number = 50): Promise<any[]> {
    // This would fetch from a webhook_delivery_logs table
    // For now, return mock data structure
    const webhook = await this.findOne(tenantId, webhookId);

    return [
      {
        id: '1',
        webhookId: webhook.id,
        event: 'player.registered',
        statusCode: 200,
        responseTime: 150,
        success: true,
        timestamp: new Date().toISOString(),
      },
    ];
  }

  getAvailableEvents(): { event: WebhookEvent; category: string; description: string }[] {
    return [
      // Player events
      { event: WebhookEvent.PLAYER_REGISTERED, category: 'Player', description: 'Player completed registration' },
      { event: WebhookEvent.PLAYER_VERIFIED, category: 'Player', description: 'Player email/phone verified' },
      { event: WebhookEvent.PLAYER_SUSPENDED, category: 'Player', description: 'Player account suspended' },
      { event: WebhookEvent.PLAYER_LOGIN, category: 'Player', description: 'Player logged in' },

      // Transaction events
      { event: WebhookEvent.DEPOSIT_COMPLETED, category: 'Transaction', description: 'Deposit transaction completed' },
      { event: WebhookEvent.DEPOSIT_FAILED, category: 'Transaction', description: 'Deposit transaction failed' },
      { event: WebhookEvent.WITHDRAWAL_REQUESTED, category: 'Transaction', description: 'Withdrawal requested' },
      { event: WebhookEvent.WITHDRAWAL_COMPLETED, category: 'Transaction', description: 'Withdrawal completed' },
      { event: WebhookEvent.WITHDRAWAL_REJECTED, category: 'Transaction', description: 'Withdrawal rejected' },

      // Game events
      { event: WebhookEvent.GAME_SESSION_START, category: 'Game', description: 'Player started game session' },
      { event: WebhookEvent.GAME_SESSION_END, category: 'Game', description: 'Game session ended' },
      { event: WebhookEvent.BIG_WIN, category: 'Game', description: 'Player achieved a big win' },

      // Bonus events
      { event: WebhookEvent.BONUS_CLAIMED, category: 'Bonus', description: 'Player claimed a bonus' },
      { event: WebhookEvent.BONUS_EXPIRED, category: 'Bonus', description: 'Player bonus expired' },
      { event: WebhookEvent.BONUS_COMPLETED, category: 'Bonus', description: 'Bonus wagering completed' },

      // KYC events
      { event: WebhookEvent.KYC_SUBMITTED, category: 'KYC', description: 'KYC documents submitted' },
      { event: WebhookEvent.KYC_APPROVED, category: 'KYC', description: 'KYC verification approved' },
      { event: WebhookEvent.KYC_REJECTED, category: 'KYC', description: 'KYC verification rejected' },

      // Compliance events
      { event: WebhookEvent.AML_ALERT, category: 'Compliance', description: 'AML alert triggered' },
      { event: WebhookEvent.RG_LIMIT_TRIGGERED, category: 'Compliance', description: 'Responsible gaming limit triggered' },
    ];
  }

  private generateSignature(payload: any, secret: string): string {
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(JSON.stringify(payload));
    return `sha256=${hmac.digest('hex')}`;
  }
}
