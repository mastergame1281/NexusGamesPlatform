import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiBody, ApiResponse } from '@nestjs/swagger';
import { IsUUID, IsNumber, IsString, IsOptional, Min } from 'class-validator';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PaymentService } from '../payment/payment.service';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string };
}

/**
 * DTO for creating a payout
 */
class CreatePayoutDto {
  @ApiProperty({ description: 'Affiliate UUID' })
  @IsUUID()
  affiliateId: string;

  @ApiProperty({ description: 'Payout amount', minimum: 0.01 })
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({
    description: 'Payment method (bank_transfer, crypto, paypal, skrill, neteller)',
    example: 'bank_transfer'
  })
  @IsOptional()
  @IsString()
  method?: string;

  @ApiPropertyOptional({ description: 'Currency code', example: 'USD' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: 'Additional notes' })
  @IsOptional()
  @IsString()
  notes?: string;
}

/**
 * Payouts Controller - Alias for Payments to match frontend expectations
 * The frontend calls /payouts/* but the backend service is named PaymentService
 * This controller provides compatibility layer for the frontend
 */
@ApiTags('payouts')
@Controller('payouts')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PayoutController {
  constructor(private readonly paymentService: PaymentService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }
    return tenantId;
  }

  @Get()
  @ApiOperation({ summary: 'Get affiliate payouts' })
  async getPayouts(
    @Req() req: AuthenticatedRequest,
    @Query('affiliateId') affiliateId: string,
    @Query('status') status?: string,
  ) {
    if (!affiliateId) {
      throw new BadRequestException('affiliateId query parameter is required');
    }
    const tenantId = this.getTenantId(req);
    return this.paymentService.getPayments(tenantId, affiliateId, status);
  }

  @Get('status/:affiliateId')
  @ApiOperation({ summary: 'Get payout status for affiliate' })
  async getPayoutStatus(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
  ) {
    const tenantId = this.getTenantId(req);
    // Get all payments to determine status
    const allPayments = await this.paymentService.getPayments(tenantId, affiliateId);

    // Calculate status summary from all payments
    const pending = allPayments.filter((p: any) => p.status === 'PENDING').length;
    const processing = allPayments.filter((p: any) => p.status === 'PROCESSING').length;
    const completed = allPayments.filter((p: any) => p.status === 'COMPLETED').length;
    const failed = allPayments.filter((p: any) => p.status === 'FAILED').length;

    return {
      affiliateId,
      status: {
        pending,
        processing,
        completed,
        failed,
        total: allPayments.length,
      },
      lastPayoutDate: allPayments[0]?.createdAt || null,
    };
  }

  @Get('history/:affiliateId')
  @ApiOperation({ summary: 'Get payout history for affiliate' })
  async getPayoutHistory(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.paymentService.getPaymentHistory(tenantId, affiliateId);
  }

  /**
   * Create a payout - Direct POST endpoint
   * POST /payouts
   * Frontend expects: { affiliateId, amount, method }
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new payout' })
  @ApiBody({ type: CreatePayoutDto })
  @ApiResponse({ status: 201, description: 'Payout created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid request' })
  async createPayout(@Req() req: AuthenticatedRequest, @Body() dto: CreatePayoutDto) {
    const tenantId = this.getTenantId(req);

    // Map payout request to payment creation
    const now = new Date();
    const paymentData = {
      affiliateId: dto.affiliateId,
      amount: dto.amount,
      paymentMethod: dto.method || 'bank_transfer',
      currency: dto.currency || 'USD',
      periodStart: now,
      periodEnd: now,
      accountDetails: {},
    };

    const result = await this.paymentService.createPayment(tenantId, paymentData);

    return {
      success: true,
      message: 'Payout created successfully',
      data: result,
    };
  }

  @Post('request')
  @ApiOperation({ summary: 'Request a new payout (legacy endpoint)' })
  async requestPayout(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);

    // Validate required fields for payout request
    if (!data.affiliateId || !data.amount) {
      throw new BadRequestException(
        'affiliateId and amount are required for payout request',
      );
    }

    // Map payout request to payment creation
    const now = new Date();
    const paymentData = {
      affiliateId: data.affiliateId,
      amount: data.amount,
      paymentMethod: data.method || data.paymentMethod || 'bank_transfer',
      currency: data.currency || 'USD',
      periodStart: data.periodStart || now,
      periodEnd: data.periodEnd || now,
      accountDetails: data.accountDetails || {},
    };

    return this.paymentService.createPayment(tenantId, paymentData);
  }
}
