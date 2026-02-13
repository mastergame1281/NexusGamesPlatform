import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Req,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request } from 'express';

import { SmsService } from './sms.service';
import { SendSmsDto, CheckDeliveryStatusDto } from './dto/send-sms.dto';

/**
 * SMS Controller
 *
 * REST API endpoints for SMS operations:
 * - POST /sms/send - Send a single SMS
 * - POST /sms/delivery-status - Check delivery status
 * - GET /sms/providers - List available providers
 *
 * Note: In production, add proper authentication guards (JwtAuthGuard).
 */
// @UseGuards(JwtAuthGuard)
@Controller('sms')
export class SmsController {
  private readonly logger = new Logger(SmsController.name);

  constructor(private readonly smsService: SmsService) {}

  /**
   * Send an SMS message
   * POST /api/v1/sms/send
   */
  @Post('send')
  @HttpCode(HttpStatus.OK)
  async sendSms(@Body() dto: SendSmsDto, @Req() req: Request) {
    const userId = (req as any).user?.id;
    const tenantId = dto.tenantId || (req.headers['x-tenant-id'] as string);

    this.logger.debug(`SMS send request to ${this.maskPhone(dto.to)} from tenant ${tenantId || 'default'}`);

    const result = await this.smsService.sendSms({
      to: dto.to,
      message: dto.message,
      tenantId,
      senderId: dto.senderId,
      referenceId: dto.referenceId,
      userId,
    });

    return {
      success: result.success,
      messageId: result.messageId,
      provider: result.provider,
      status: result.status,
      usedFallback: result.usedFallback,
      ...(result.error ? { error: result.error } : {}),
    };
  }

  /**
   * Check delivery status of a sent message
   * POST /api/v1/sms/delivery-status
   */
  @Post('delivery-status')
  @HttpCode(HttpStatus.OK)
  async checkDeliveryStatus(@Body() dto: CheckDeliveryStatusDto) {
    const status = await this.smsService.getDeliveryStatus(dto.messageId, dto.provider);

    return {
      messageId: status.messageId,
      status: status.status,
      updatedAt: status.updatedAt,
      ...(status.errorCode ? { errorCode: status.errorCode } : {}),
      ...(status.errorMessage ? { errorMessage: status.errorMessage } : {}),
    };
  }

  /**
   * List available SMS providers and their configuration status
   * GET /api/v1/sms/providers
   */
  @Get('providers')
  async listProviders() {
    const providers = this.smsService.getProviderStatus();
    return { providers };
  }

  private maskPhone(phone: string): string {
    if (phone.length <= 6) return '****';
    return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
  }
}
