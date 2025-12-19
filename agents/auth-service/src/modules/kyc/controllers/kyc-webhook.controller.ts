import {
  Controller,
  Post,
  Body,
  Headers,
  HttpCode,
  HttpStatus,
  Logger,
  BadRequestException,
  UnauthorizedException,
  Inject,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { KycService } from '../services/kyc.service';
import { IKycProvider } from '../interfaces/kyc-provider.interface';
import { WebhookEventDto } from '../dto/kyc.dto';

/**
 * KYC Webhook Controller
 * Handles webhooks from KYC providers
 */
@ApiTags('KYC Webhooks')
@Controller('kyc/webhooks')
export class KycWebhookController {
  private readonly logger = new Logger(KycWebhookController.name);

  constructor(
    private kycService: KycService,
    @Inject('KYC_PROVIDER')
    private kycProvider: IKycProvider,
  ) {}

  /**
   * Handle Jumio webhook
   */
  @Post('jumio')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Handle Jumio webhook events' })
  @ApiHeader({ name: 'X-Jumio-Signature', description: 'Webhook signature' })
  @ApiResponse({ status: 200, description: 'Webhook processed successfully' })
  @ApiResponse({ status: 401, description: 'Invalid webhook signature' })
  async handleJumioWebhook(
    @Body() payload: any,
    @Headers('x-jumio-signature') signature: string,
    @Headers() headers: Record<string, string>,
  ) {
    this.logger.log('Received Jumio webhook');

    // Only process if using Jumio provider
    if (this.kycProvider.providerName !== 'jumio') {
      this.logger.warn('Received Jumio webhook but provider is not Jumio');
      return { success: false, message: 'Provider mismatch' };
    }

    // Verify webhook signature
    const isValid = await this.kycProvider.verifyWebhook({
      signature,
      payload,
      headers,
    });

    if (!isValid) {
      this.logger.error('Invalid Jumio webhook signature');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    // Parse webhook payload
    const parsedData = await this.kycProvider.parseWebhookPayload(payload);

    // Update verification status
    try {
      await this.kycService.updateStatus(
        parsedData.verificationId,
        parsedData.status,
        parsedData.data,
        parsedData.data.riskScore,
        parsedData.data.rejectionReason,
      );

      this.logger.log(`Jumio webhook processed for verification ${parsedData.verificationId}`);
      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to process Jumio webhook: ${error.message}`, error.stack);
      throw new BadRequestException(`Failed to process webhook: ${error.message}`);
    }
  }

  /**
   * Handle Onfido webhook
   */
  @Post('onfido')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Handle Onfido webhook events' })
  @ApiHeader({ name: 'X-SHA2-Signature', description: 'Webhook signature' })
  @ApiResponse({ status: 200, description: 'Webhook processed successfully' })
  @ApiResponse({ status: 401, description: 'Invalid webhook signature' })
  async handleOnfidoWebhook(
    @Body() payload: any,
    @Headers('x-sha2-signature') signature: string,
    @Headers() headers: Record<string, string>,
  ) {
    this.logger.log('Received Onfido webhook');

    // Only process if using Onfido provider
    if (this.kycProvider.providerName !== 'onfido') {
      this.logger.warn('Received Onfido webhook but provider is not Onfido');
      return { success: false, message: 'Provider mismatch' };
    }

    // Verify webhook signature
    const isValid = await this.kycProvider.verifyWebhook({
      signature,
      payload,
      headers,
    });

    if (!isValid) {
      this.logger.error('Invalid Onfido webhook signature');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    // Parse webhook payload
    const parsedData = await this.kycProvider.parseWebhookPayload(payload);

    // Update verification status
    try {
      await this.kycService.updateStatus(
        parsedData.verificationId,
        parsedData.status,
        parsedData.data,
        parsedData.data.riskScore,
        parsedData.data.rejectionReason,
      );

      this.logger.log(`Onfido webhook processed for verification ${parsedData.verificationId}`);
      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to process Onfido webhook: ${error.message}`, error.stack);
      throw new BadRequestException(`Failed to process webhook: ${error.message}`);
    }
  }

  /**
   * Handle Shufti Pro webhook
   */
  @Post('shufti-pro')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Handle Shufti Pro webhook events' })
  @ApiHeader({ name: 'Signature', description: 'Webhook signature' })
  @ApiResponse({ status: 200, description: 'Webhook processed successfully' })
  @ApiResponse({ status: 401, description: 'Invalid webhook signature' })
  async handleShuftiProWebhook(
    @Body() payload: any,
    @Headers('signature') signature: string,
    @Headers() headers: Record<string, string>,
  ) {
    this.logger.log('Received Shufti Pro webhook');

    // Only process if using Shufti Pro provider
    if (this.kycProvider.providerName !== 'shufti-pro') {
      this.logger.warn('Received Shufti Pro webhook but provider is not Shufti Pro');
      return { success: false, message: 'Provider mismatch' };
    }

    // Verify webhook signature
    const isValid = await this.kycProvider.verifyWebhook({
      signature,
      payload,
      headers,
    });

    if (!isValid) {
      this.logger.error('Invalid Shufti Pro webhook signature');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    // Parse webhook payload
    const parsedData = await this.kycProvider.parseWebhookPayload(payload);

    // Update verification status
    try {
      await this.kycService.updateStatus(
        parsedData.verificationId,
        parsedData.status,
        parsedData.data,
        parsedData.data.riskScore,
        parsedData.data.rejectionReason,
      );

      this.logger.log(`Shufti Pro webhook processed for verification ${parsedData.verificationId}`);
      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to process Shufti Pro webhook: ${error.message}`, error.stack);
      throw new BadRequestException(`Failed to process webhook: ${error.message}`);
    }
  }

  /**
   * Handle Mock KYC webhook (for testing)
   */
  @Post('mock')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Handle Mock KYC webhook events (testing only)' })
  @ApiResponse({ status: 200, description: 'Webhook processed successfully' })
  async handleMockWebhook(@Body() payload: WebhookEventDto) {
    this.logger.log(`Received Mock webhook for verification ${payload.verificationId}`);

    // Only process if using Mock provider
    if (this.kycProvider.providerName !== 'mock') {
      this.logger.warn('Received Mock webhook but provider is not Mock');
      return { success: false, message: 'Provider mismatch' };
    }

    // Parse webhook payload
    const parsedData = await this.kycProvider.parseWebhookPayload(payload);

    // Update verification status
    try {
      await this.kycService.updateStatus(
        parsedData.verificationId,
        parsedData.status,
        parsedData.data,
        parsedData.data?.riskScore,
        parsedData.data?.rejectionReason,
      );

      this.logger.log(`Mock webhook processed for verification ${parsedData.verificationId}`);
      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to process Mock webhook: ${error.message}`, error.stack);
      throw new BadRequestException(`Failed to process webhook: ${error.message}`);
    }
  }

  /**
   * Generic webhook handler (auto-detects provider)
   */
  @Post('generic')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generic webhook handler (auto-detects provider)' })
  @ApiResponse({ status: 200, description: 'Webhook processed successfully' })
  async handleGenericWebhook(
    @Body() payload: any,
    @Headers() headers: Record<string, string>,
  ) {
    this.logger.log('Received generic webhook');

    // Extract signature from various possible header names
    const signature =
      headers['x-jumio-signature'] ||
      headers['x-sha2-signature'] ||
      headers['signature'] ||
      '';

    // Verify webhook signature
    const isValid = await this.kycProvider.verifyWebhook({
      signature,
      payload,
      headers,
    });

    if (!isValid) {
      this.logger.error('Invalid webhook signature');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    // Parse webhook payload
    const parsedData = await this.kycProvider.parseWebhookPayload(payload);

    // Update verification status
    try {
      await this.kycService.updateStatus(
        parsedData.verificationId,
        parsedData.status,
        parsedData.data,
        parsedData.data.riskScore,
        parsedData.data.rejectionReason,
      );

      this.logger.log(`Generic webhook processed for verification ${parsedData.verificationId}`);
      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to process generic webhook: ${error.message}`, error.stack);
      throw new BadRequestException(`Failed to process webhook: ${error.message}`);
    }
  }
}
