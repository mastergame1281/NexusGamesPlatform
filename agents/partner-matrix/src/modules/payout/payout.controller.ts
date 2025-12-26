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
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PaymentService } from '../payment/payment.service';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string };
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

  @Post('request')
  @ApiOperation({ summary: 'Request a new payout' })
  async requestPayout(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);

    // Validate required fields for payout request
    if (!data.affiliateId || !data.amount) {
      throw new BadRequestException(
        'affiliateId and amount are required for payout request',
      );
    }

    // Map payout request to payment creation
    const paymentData = {
      ...data,
      type: 'PAYOUT',
      status: 'PENDING',
    };

    return this.paymentService.createPayment(tenantId, paymentData);
  }
}
