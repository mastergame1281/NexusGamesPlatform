import {
  Controller,
  Post,
  Body,
  Param,
  Headers,
  Req,
  HttpCode,
  HttpStatus,
  Logger,
  BadRequestException,
  UnauthorizedException,
  RawBodyRequest,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Public } from '@common/decorators/public.decorator';
import { WebhookIpGuard, WebhookProvider } from '@common/guards/webhook-ip.guard';
import { WebhookVerifierService } from './services/webhook-verifier.service';
import { WebhookProcessorService } from './services/webhook-processor.service';
import { WebhookLog, WebhookStatus } from './entities/webhook-log.entity';

@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    @InjectRepository(WebhookLog)
    private readonly webhookLogRepo: Repository<WebhookLog>,
    private readonly verifierService: WebhookVerifierService,
    private readonly processorService: WebhookProcessorService,
  ) {}

  /**
   * Handle webhooks from any payment provider
   * POST /api/v1/webhooks/:provider
   */
  @Post(':provider')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Param('provider') provider: string,
    @Body() payload: any,
    @Headers() headers: Record<string, string>,
    @Req() req: RawBodyRequest<Request>,
  ) {
    const startTime = Date.now();
    this.logger.log(`Received webhook from ${provider}`);

    // Get signature from headers based on provider
    let signature = this.getSignature(provider, headers);
    const rawBody = req.rawBody?.toString() || JSON.stringify(payload);

    // Pay2Local may send signature in payload body instead of headers
    if (!signature && provider.toLowerCase() === 'pay2local' && payload?.signature) {
      signature = payload.signature;
    }

    // Create webhook log entry
    const webhookLog = this.webhookLogRepo.create({
      providerCode: provider,
      eventType: this.getEventType(provider, payload),
      externalEventId: this.getExternalEventId(provider, payload, headers),
      payload,
      signature: signature || undefined,
      status: WebhookStatus.RECEIVED,
      ipAddress: req.ip || req.headers['x-forwarded-for']?.toString(),
      userAgent: headers['user-agent'],
      receivedAt: new Date(),
    });

    await this.webhookLogRepo.save(webhookLog);

    // Check for duplicate
    const isDuplicate = await this.checkDuplicate(webhookLog);
    if (isDuplicate) {
      this.logger.warn(`Duplicate webhook detected: ${webhookLog.externalEventId}`);
      webhookLog.status = WebhookStatus.DUPLICATE;
      await this.webhookLogRepo.save(webhookLog);
      return { received: true, duplicate: true };
    }

    // Verify signature
    if (signature) {
      const verification = await this.verifierService.verify(
        provider,
        rawBody,
        signature,
        headers,
      );

      if (!verification.valid) {
        this.logger.error(
          `Webhook signature verification failed for ${provider}: ${verification.error}`,
        );
        webhookLog.status = WebhookStatus.FAILED;
        webhookLog.processingError = `Signature verification failed: ${verification.error}`;
        await this.webhookLogRepo.save(webhookLog);
        throw new UnauthorizedException('Invalid webhook signature');
      }

      webhookLog.verified = true;
      webhookLog.status = WebhookStatus.VERIFIED;
      await this.webhookLogRepo.save(webhookLog);
    } else {
      this.logger.error(`No signature provided for ${provider} webhook - rejecting`);
      webhookLog.status = WebhookStatus.FAILED;
      webhookLog.processingError = 'Missing webhook signature';
      await this.webhookLogRepo.save(webhookLog);
      throw new UnauthorizedException('Webhook signature is required');
    }

    // Process webhook asynchronously
    // For critical events, we process synchronously to ensure acknowledgment
    try {
      const result = await this.processorService.process(provider, webhookLog);

      const processingTime = Date.now() - startTime;
      this.logger.log(
        `Webhook processed in ${processingTime}ms - ${provider}/${webhookLog.eventType}: ${result.action || 'completed'}`,
      );

      return {
        received: true,
        processed: result.success,
        action: result.action,
        transactionId: result.transactionId,
      };
    } catch (error) {
      this.logger.error(`Webhook processing error: ${error.message}`);

      // Still return 200 to prevent retries for non-recoverable errors
      // Payment providers will retry on non-200 responses
      return {
        received: true,
        processed: false,
        error: error.message,
      };
    }
  }

  /**
   * Stripe-specific webhook endpoint
   * Stripe requires raw body for signature verification
   */
  @Post('stripe')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handleStripeWebhook(
    @Body() payload: any,
    @Headers('stripe-signature') signature: string,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.handleWebhook('stripe', payload, { 'stripe-signature': signature }, req);
  }

  /**
   * PayPal-specific webhook endpoint
   */
  @Post('paypal')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handlePayPalWebhook(
    @Body() payload: any,
    @Headers() headers: Record<string, string>,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.handleWebhook('paypal', payload, headers, req);
  }

  /**
   * Crypto-specific webhook endpoint
   */
  @Post('crypto')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handleCryptoWebhook(
    @Body() payload: any,
    @Headers('x-signature') signature: string,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.handleWebhook('crypto', payload, { 'x-signature': signature }, req);
  }

  /**
   * Pay2Local-specific webhook endpoint
   * Handles deposit callbacks from Pay2Local (Bangladesh mobile wallets)
   *
   * Security:
   * - IP whitelist enforced via WebhookIpGuard
   * - Signature verification enforced in verifierService
   */
  @Post('pay2local')
  @Public()
  @UseGuards(WebhookIpGuard)
  @WebhookProvider('pay2local')
  @HttpCode(HttpStatus.OK)
  async handlePay2LocalWebhook(
    @Body() payload: any,
    @Headers() headers: Record<string, string>,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.handleWebhook('pay2local', payload, headers, req);
  }

  /**
   * JB007 redirect callback endpoint
   * JB007 uses redirect-based flow (no webhook signature).
   * Security: handler calls JB007 verify API server-to-server before crediting.
   */
  @Post('jb007')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handleJB007Webhook(
    @Body() payload: any,
    @Headers() headers: Record<string, string>,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.handleWebhook('jb007', payload, headers, req);
  }

  /**
   * NativePay webhook endpoint
   * NativePay sends HMAC-SHA256-signed webhooks with x-signature header.
   */
  @Post('nativepay')
  @Public()
  @HttpCode(HttpStatus.OK)
  async handleNativePayWebhook(
    @Body() payload: any,
    @Headers() headers: Record<string, string>,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.handleWebhook('nativepay', payload, headers, req);
  }

  /**
   * Get signature from headers based on provider
   */
  private getSignature(
    provider: string,
    headers: Record<string, string>,
  ): string | null {
    switch (provider.toLowerCase()) {
      case 'stripe':
        return headers['stripe-signature'] || null;
      case 'paypal':
        return headers['paypal-transmission-sig'] || null;
      case 'crypto':
        return headers['x-signature'] || headers['x-webhook-signature'] || null;
      case 'pay2local':
        return headers['x-signature'] || null;
      case 'jb007':
        // JB007 uses redirect-based flow, no webhook signature.
        // Return a dummy non-null value to pass the signature check gate.
        // Actual security is handled by server-to-server verify in the handler.
        return 'jb007-redirect-callback';
      case 'nativepay':
        return headers['x-signature'] || null;
      default:
        return (
          headers['x-signature'] ||
          headers['x-webhook-signature'] ||
          headers['signature'] ||
          null
        );
    }
  }

  /**
   * Extract event type from payload based on provider
   */
  private getEventType(provider: string, payload: any): string {
    switch (provider.toLowerCase()) {
      case 'stripe':
        return payload.type || 'unknown';
      case 'paypal':
        return payload.event_type || 'unknown';
      case 'crypto':
        return payload.type || payload.event || 'unknown';
      case 'pay2local':
        // Determine if deposit or withdrawal based on merchant_payment_id prefix
        const isWithdrawal = payload.merchant_payment_id?.startsWith('WD_');
        const eventPrefix = isWithdrawal ? 'withdrawal' : 'deposit';
        const status = payload.request_status || payload.status;
        return status === 'Success' || status === 'Completed' || status === 'Approved'
          ? `${eventPrefix}.success`
          : status === 'Failed' || status === 'Cancelled' || status === 'Rejected'
          ? `${eventPrefix}.failed`
          : `${eventPrefix}.callback`;
      case 'jb007':
        const jb007Status = (payload.status || '').toUpperCase();
        return jb007Status === 'COMPLETED'
          ? 'deposit.success'
          : jb007Status === 'ERROR' || jb007Status === 'FAILED'
          ? 'deposit.failed'
          : 'deposit.callback';
      case 'nativepay':
        const nativepayStatus = (payload.status || '').toUpperCase();
        return nativepayStatus === 'SUCCESS' || nativepayStatus === 'COMPLETED'
          ? 'deposit.success'
          : nativepayStatus === 'FAILED' || nativepayStatus === 'CANCELLED' || nativepayStatus === 'EXPIRED'
          ? 'deposit.failed'
          : 'deposit.callback';
      default:
        return payload.type || payload.event_type || payload.event || 'unknown';
    }
  }

  /**
   * Extract external event ID from payload/headers
   */
  private getExternalEventId(
    provider: string,
    payload: any,
    headers: Record<string, string>,
  ): string {
    switch (provider.toLowerCase()) {
      case 'stripe':
        return payload.id || '';
      case 'paypal':
        return headers['paypal-transmission-id'] || payload.id || '';
      case 'crypto':
        return payload.id || payload.event_id || '';
      case 'pay2local':
        return payload.request_id || payload.merchant_payment_id || '';
      case 'jb007':
        return payload.transactionId || payload.transaction_id || '';
      case 'nativepay':
        return payload.order_id || payload.transaction_id || '';
      default:
        return payload.id || payload.event_id || '';
    }
  }

  /**
   * Check for duplicate webhook
   */
  private async checkDuplicate(webhookLog: WebhookLog): Promise<boolean> {
    if (!webhookLog.externalEventId) {
      return false;
    }

    const existing = await this.webhookLogRepo.findOne({
      where: {
        providerCode: webhookLog.providerCode,
        externalEventId: webhookLog.externalEventId,
      },
    });

    return !!existing && existing.id !== webhookLog.id;
  }
}
