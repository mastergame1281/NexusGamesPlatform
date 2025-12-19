import { Controller, Get, Post, Body, Param, Query, Patch, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PaymentService } from './payment.service';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string; };
}

@ApiTags('payments')
@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('Tenant context required');
    return tenantId;
  }

  @Post()
  @ApiOperation({ summary: 'Create payment' })
  create(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.paymentService.createPayment(tenantId, data);
  }

  @Patch(':id/process')
  @ApiOperation({ summary: 'Process payment' })
  process(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.paymentService.processPayment(tenantId, id);
  }

  @Patch(':id/complete')
  @ApiOperation({ summary: 'Complete payment' })
  complete(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body('transactionId') transactionId: string) {
    const tenantId = this.getTenantId(req);
    return this.paymentService.completePayment(tenantId, id, transactionId);
  }

  @Get('affiliate/:affiliateId')
  @ApiOperation({ summary: 'Get affiliate payments' })
  getPayments(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query('status') status?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.paymentService.getPayments(tenantId, affiliateId, status);
  }

  @Get('history/:affiliateId')
  @ApiOperation({ summary: 'Get payment history' })
  getHistory(@Req() req: AuthenticatedRequest, @Param('affiliateId') affiliateId: string) {
    const tenantId = this.getTenantId(req);
    return this.paymentService.getPaymentHistory(tenantId, affiliateId);
  }
}
