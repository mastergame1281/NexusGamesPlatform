import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { PaymentMethod } from '@prisma/client';
import { IPaymentAdapter } from './adapters/payment-adapter.interface';
import { BankTransferAdapter } from './adapters/bank-transfer.adapter';
import { PayPalAdapter } from './adapters/paypal.adapter';
import { CryptoAdapter } from './adapters/crypto.adapter';

interface PayoutResult {
  processed: number;
  failed: number;
  total: number;
  details: Array<{
    affiliateId: string;
    amount: number;
    status: 'success' | 'failed';
    error?: string;
  }>;
}

interface RetryResult {
  retried: number;
  succeeded: number;
  failed: number;
}

@Injectable()
export class PayoutService {
  private readonly logger = new Logger(PayoutService.name);
  private paymentAdapters: Map<PaymentMethod, IPaymentAdapter>;

  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
    private config: ConfigService,
    @InjectQueue('payout-processing') private payoutQueue: Queue,
  ) {
    // Initialize payment adapters
    this.paymentAdapters = new Map<PaymentMethod, IPaymentAdapter>();
    this.paymentAdapters.set(PaymentMethod.BANK_TRANSFER, new BankTransferAdapter(config));
    this.paymentAdapters.set(PaymentMethod.PAYPAL, new PayPalAdapter(config));
    this.paymentAdapters.set(PaymentMethod.SKRILL, new PayPalAdapter(config)); // Use PayPal adapter for Skrill
    this.paymentAdapters.set(PaymentMethod.NETELLER, new PayPalAdapter(config)); // Use PayPal adapter for Neteller
    this.paymentAdapters.set(PaymentMethod.CRYPTO, new CryptoAdapter(config));
    this.paymentAdapters.set(PaymentMethod.WIRE, new BankTransferAdapter(config)); // Use bank transfer for wire
  }

  /**
   * Process all pending payouts for affiliates with approved commissions
   */
  async processPendingPayouts(tenantId: string): Promise<PayoutResult> {
    const minThreshold = this.config.get('payout.minimumThreshold', 100);

    // Find affiliates with approved commissions above threshold
    const affiliatesWithCommissions = await this.prisma.commission.groupBy({
      by: ['affiliateId'],
      where: {
        tenantId,
        status: 'APPROVED',
        paymentId: null,
      },
      _sum: {
        commissionAmount: true,
      },
      having: {
        commissionAmount: {
          _sum: {
            gte: minThreshold,
          },
        },
      },
    });

    const result: PayoutResult = {
      processed: 0,
      failed: 0,
      total: affiliatesWithCommissions.length,
      details: [],
    };

    for (const item of affiliatesWithCommissions) {
      try {
        const affiliateId = item.affiliateId;
        const totalAmount = parseFloat(item._sum.commissionAmount?.toString() || '0');

        // Get affiliate details
        const affiliate = await this.prisma.affiliate.findFirst({
          where: { id: affiliateId, tenantId },
        });

        if (!affiliate) {
          this.logger.warn(`Affiliate ${affiliateId} not found`);
          continue;
        }

        // Get affiliate's preferred payment method (from metadata or default)
        const metadata = affiliate.metadata as any;
        const paymentMethod = (metadata?.paymentMethod || PaymentMethod.BANK_TRANSFER) as PaymentMethod;
        const accountDetails = metadata?.paymentDetails || {};

        // Create payout
        await this.createAndQueuePayout(tenantId, {
          affiliateId,
          amount: totalAmount,
          paymentMethod,
          accountDetails,
        });

        result.processed++;
        result.details.push({
          affiliateId,
          amount: totalAmount,
          status: 'success',
        });

        this.logger.log(`Queued payout for affiliate ${affiliateId}: ${totalAmount}`);
      } catch (error) {
        result.failed++;
        result.details.push({
          affiliateId: item.affiliateId,
          amount: parseFloat(item._sum.commissionAmount?.toString() || '0'),
          status: 'failed',
          error: error instanceof Error ? error.message : 'Unknown error',
        });

        this.logger.error(`Failed to create payout for affiliate ${item.affiliateId}:`, error);
      }
    }

    // Emit event
    await this.eventEmitter.emitAsync('payouts.processed', result);

    return result;
  }

  /**
   * Create payment record and queue processing job
   */
  async createAndQueuePayout(tenantId: string, data: {
    affiliateId: string;
    amount: number;
    paymentMethod: PaymentMethod;
    accountDetails: any;
  }) {
    // Get all approved commissions for this affiliate
    const commissions = await this.prisma.commission.findMany({
      where: {
        tenantId,
        affiliateId: data.affiliateId,
        status: 'APPROVED',
        paymentId: null,
      },
      orderBy: {
        calculationDate: 'asc',
      },
    });

    if (commissions.length === 0) {
      return null;
    }

    // Get date range
    const periodStart = commissions[0].calculationDate;
    const periodEnd = commissions[commissions.length - 1].calculationDate;

    // Create payment record in transaction
    const payment = await this.prisma.$transaction(async (tx) => {
      // Create payment
      const pmt = await tx.payment.create({
        data: {
          tenantId,
          affiliateId: data.affiliateId,
          amount: data.amount,
          currency: 'USD',
          paymentMethod: data.paymentMethod,
          status: 'PENDING',
          periodStart,
          periodEnd,
          accountDetails: data.accountDetails,
          processingFee: data.amount * 0.02, // 2% fee
          netAmount: data.amount * 0.98,
        },
      });

      // Link all commissions to this payment
      await tx.commission.updateMany({
        where: {
          id: { in: commissions.map((c) => c.id) },
        },
        data: {
          paymentId: pmt.id,
        },
      });

      return pmt;
    });

    // Queue for processing
    await this.payoutQueue.add('process-payout', {
      paymentId: payment.id,
      affiliateId: data.affiliateId,
      amount: data.amount,
      paymentMethod: data.paymentMethod,
    });

    await this.eventEmitter.emitAsync('payout.created', payment);

    return payment;
  }

  /**
   * Process a single payout (called by queue worker)
   */
  async processPayoutJob(paymentId: string, retryCount: number = 0): Promise<boolean> {
    const maxRetries = this.config.get('payout.maxRetryAttempts', 3);

    try {
      const payment = await this.prisma.payment.findUnique({
        where: { id: paymentId },
        include: {
          affiliate: true,
        },
      });

      if (!payment) {
        throw new Error(`Payment ${paymentId} not found`);
      }

      if (payment.status === 'COMPLETED') {
        this.logger.warn(`Payment ${paymentId} already completed`);
        return true;
      }

      // Update status to processing
      await this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: 'PROCESSING',
          processedAt: new Date(),
        },
      });

      // Get appropriate payment adapter
      const adapter = this.paymentAdapters.get(payment.paymentMethod);
      if (!adapter) {
        throw new Error(`No adapter found for payment method ${payment.paymentMethod}`);
      }

      // Process payment via adapter
      const result = await adapter.processPayment({
        paymentId: payment.id,
        affiliateId: payment.affiliateId,
        amount: payment.netAmount.toNumber(),
        currency: payment.currency,
        accountDetails: payment.accountDetails as any,
        reference: `PAYOUT-${payment.id}`,
      });

      if (result.success) {
        // Update payment and commissions
        await this.prisma.$transaction(async (tx) => {
          // Mark payment as completed
          await tx.payment.update({
            where: { id: paymentId },
            data: {
              status: 'COMPLETED',
              transactionId: result.transactionId,
              completedAt: new Date(),
            },
          });

          // Mark all commissions as paid
          await tx.commission.updateMany({
            where: { paymentId },
            data: {
              status: 'PAID',
              paidAt: new Date(),
            },
          });
        });

        await this.eventEmitter.emitAsync('payout.completed', {
          paymentId,
          affiliateId: payment.affiliateId,
          amount: payment.amount.toNumber(),
          transactionId: result.transactionId,
        });

        this.logger.log(`Payout ${paymentId} completed successfully`);
        return true;
      } else {
        throw new Error(result.error || 'Payment processing failed');
      }
    } catch (error) {
      this.logger.error(`Error processing payout ${paymentId}:`, error);

      // Handle retry logic
      if (retryCount < maxRetries) {
        this.logger.log(`Scheduling retry ${retryCount + 1}/${maxRetries} for payout ${paymentId}`);
        await this.payoutQueue.add(
          'process-payout',
          {
            paymentId,
            retryCount: retryCount + 1,
          },
          {
            delay: Math.pow(2, retryCount) * 60000, // Exponential backoff: 1min, 2min, 4min
          },
        );
      } else {
        // Max retries reached, mark as failed
        await this.prisma.payment.update({
          where: { id: paymentId },
          data: {
            status: 'FAILED',
            notes: `Failed after ${maxRetries} attempts: ${error instanceof Error ? error.message : 'Unknown error'}`,
          },
        });

        await this.eventEmitter.emitAsync('payout.failed', {
          paymentId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });

        this.logger.error(`Payout ${paymentId} failed after ${maxRetries} retries`);
      }

      return false;
    }
  }

  /**
   * Retry failed payouts
   */
  async retryFailedPayouts(tenantId: string): Promise<RetryResult> {
    const failedPayments = await this.prisma.payment.findMany({
      where: {
        tenantId,
        status: 'FAILED',
        createdAt: {
          gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
        },
      },
      take: 50, // Limit batch size
    });

    const result: RetryResult = {
      retried: failedPayments.length,
      succeeded: 0,
      failed: 0,
    };

    for (const payment of failedPayments) {
      try {
        // Reset status to pending
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: 'PENDING',
            notes: `Retry attempt at ${new Date().toISOString()}`,
          },
        });

        // Queue for processing
        await this.payoutQueue.add('process-payout', {
          paymentId: payment.id,
          retryCount: 0, // Reset retry count
        });

        result.succeeded++;
      } catch (error) {
        result.failed++;
        this.logger.error(`Failed to retry payment ${payment.id}:`, error);
      }
    }

    return result;
  }

  /**
   * Generate weekly payout summary
   */
  async generateWeeklySummary(tenantId: string) {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [completed, failed, pending, totalAmount] = await Promise.all([
      this.prisma.payment.count({
        where: {
          tenantId,
          status: 'COMPLETED',
          completedAt: { gte: weekAgo },
        },
      }),
      this.prisma.payment.count({
        where: {
          tenantId,
          status: 'FAILED',
          createdAt: { gte: weekAgo },
        },
      }),
      this.prisma.payment.count({
        where: {
          tenantId,
          status: { in: ['PENDING', 'PROCESSING'] },
        },
      }),
      this.prisma.payment.aggregate({
        where: {
          tenantId,
          status: 'COMPLETED',
          completedAt: { gte: weekAgo },
        },
        _sum: { amount: true },
      }),
    ]);

    const summary = {
      period: {
        start: weekAgo,
        end: new Date(),
      },
      completed,
      failed,
      pending,
      totalAmount: parseFloat(totalAmount._sum.amount?.toString() || '0'),
    };

    await this.eventEmitter.emitAsync('payout.weeklySummary', summary);

    return summary;
  }

  /**
   * Get payout status for an affiliate
   */
  async getAffiliatePayoutStatus(tenantId: string, affiliateId: string) {
    const [approvedCommissions, lastPayment, totalPaid] = await Promise.all([
      this.prisma.commission.aggregate({
        where: {
          tenantId,
          affiliateId,
          status: 'APPROVED',
          paymentId: null,
        },
        _sum: { commissionAmount: true },
      }),
      this.prisma.payment.findFirst({
        where: { tenantId, affiliateId },
        orderBy: { completedAt: 'desc' },
      }),
      this.prisma.payment.aggregate({
        where: {
          tenantId,
          affiliateId,
          status: 'COMPLETED',
        },
        _sum: { amount: true },
      }),
    ]);

    const pendingAmount = parseFloat(approvedCommissions._sum.commissionAmount?.toString() || '0');
    const minThreshold = this.config.get('payout.minimumThreshold', 100);

    return {
      pendingAmount,
      eligibleForPayout: pendingAmount >= minThreshold,
      minimumThreshold: minThreshold,
      lastPayment: lastPayment
        ? {
            amount: parseFloat(lastPayment.amount.toString()),
            date: lastPayment.completedAt,
            method: lastPayment.paymentMethod,
          }
        : null,
      totalPaid: parseFloat(totalPaid._sum.amount?.toString() || '0'),
    };
  }
}
