import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IPaymentAdapter, PaymentRequest, PaymentResponse } from './payment-adapter.interface';

@Injectable()
export class PayPalAdapter implements IPaymentAdapter {
  private readonly logger = new Logger(PayPalAdapter.name);

  constructor(private config: ConfigService) {}

  async processPayment(request: PaymentRequest): Promise<PaymentResponse> {
    try {
      this.logger.log(`Processing PayPal payment for ${request.affiliateId}: ${request.amount} ${request.currency}`);

      // Validate account details
      if (!this.validateAccountDetails(request.accountDetails)) {
        return {
          success: false,
          error: 'Invalid PayPal account details',
        };
      }

      // In production, integrate with PayPal Payouts API
      // https://developer.paypal.com/docs/api/payments.payouts-batch/v1/

      const simulateFailure = this.config.get('payout.simulateFailure', false);
      if (simulateFailure && Math.random() < 0.1) {
        throw new Error('Simulated PayPal payment failure');
      }

      // Simulate API call
      await this.delay(800);

      // Generate transaction ID (in production, this comes from PayPal)
      const transactionId = `PP-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      this.logger.log(`PayPal payment successful: ${transactionId}`);

      return {
        success: true,
        transactionId,
        metadata: {
          method: 'PAYPAL',
          email: this.maskEmail(request.accountDetails.email),
          processedAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      this.logger.error(`PayPal payment failed for ${request.affiliateId}:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'PayPal payment failed',
      };
    }
  }

  validateAccountDetails(details: any): boolean {
    if (!details || !details.email) return false;

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(details.email);
  }

  getMethodName(): string {
    return 'PayPal';
  }

  private maskEmail(email: string): string {
    if (!email) return '***';
    const [username, domain] = email.split('@');
    if (!username || !domain) return '***';

    const maskedUsername = username.length > 2
      ? username.slice(0, 2) + '***'
      : '***';

    return `${maskedUsername}@${domain}`;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
