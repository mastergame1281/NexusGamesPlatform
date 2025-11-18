import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class PaymentService {
  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  async createPayment(data: {
    affiliateId: string;
    amount: number;
    currency: string;
    paymentMethod: string;
    periodStart: Date;
    periodEnd: Date;
    accountDetails: any;
  }) {
    const payment = await this.prisma.payment.create({
      data: {
        affiliateId: data.affiliateId,
        amount: data.amount,
        currency: data.currency,
        paymentMethod: data.paymentMethod as any,
        periodStart: data.periodStart,
        periodEnd: data.periodEnd,
        accountDetails: data.accountDetails,
        processingFee: data.amount * 0.02, // 2% fee
        netAmount: data.amount * 0.98,
        status: 'PENDING',
      },
    });

    await this.eventEmitter.emitAsync('payment.created', payment);
    return payment;
  }

  async processPayment(paymentId: string) {
    const payment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'PROCESSING',
        processedAt: new Date(),
      },
    });

    // Simulate payment processing
    await this.eventEmitter.emitAsync('payment.processing', payment);
    return payment;
  }

  async completePayment(paymentId: string, transactionId: string) {
    const payment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'COMPLETED',
        transactionId,
        completedAt: new Date(),
      },
    });

    await this.eventEmitter.emitAsync('payment.completed', payment);
    return payment;
  }

  async getPayments(affiliateId: string, status?: string) {
    return this.prisma.payment.findMany({
      where: {
        affiliateId,
        status: status as any,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getPaymentHistory(affiliateId: string) {
    const payments = await this.prisma.payment.findMany({
      where: { affiliateId, status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
    });

    const total = payments.reduce((sum: number, p: any) => sum + parseFloat(p.amount.toString()), 0);

    return { payments, totalPaid: total };
  }
}
