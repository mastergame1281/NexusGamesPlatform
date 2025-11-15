import { Controller, Get, Post, Body, Param, Query, Patch } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PaymentService } from './payment.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) {}

  @Post()
  @ApiOperation({ summary: 'Create payment' })
  create(@Body() data: any) {
    return this.paymentService.createPayment(data);
  }

  @Patch(':id/process')
  @ApiOperation({ summary: 'Process payment' })
  process(@Param('id') id: string) {
    return this.paymentService.processPayment(id);
  }

  @Patch(':id/complete')
  @ApiOperation({ summary: 'Complete payment' })
  complete(@Param('id') id: string, @Body('transactionId') transactionId: string) {
    return this.paymentService.completePayment(id, transactionId);
  }

  @Get('affiliate/:affiliateId')
  @ApiOperation({ summary: 'Get affiliate payments' })
  getPayments(
    @Param('affiliateId') affiliateId: string,
    @Query('status') status?: string,
  ) {
    return this.paymentService.getPayments(affiliateId, status);
  }

  @Get('history/:affiliateId')
  @ApiOperation({ summary: 'Get payment history' })
  getHistory(@Param('affiliateId') affiliateId: string) {
    return this.paymentService.getPaymentHistory(affiliateId);
  }
}
