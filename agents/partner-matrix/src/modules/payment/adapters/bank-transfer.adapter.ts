import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IPaymentAdapter, PaymentRequest, PaymentResponse } from './payment-adapter.interface';

@Injectable()
export class BankTransferAdapter implements IPaymentAdapter {
  private readonly logger = new Logger(BankTransferAdapter.name);

  constructor(private config: ConfigService) {}

  async processPayment(request: PaymentRequest): Promise<PaymentResponse> {
    try {
      this.logger.log(`Processing bank transfer for ${request.affiliateId}: ${request.amount} ${request.currency}`);

      // Validate account details
      if (!this.validateAccountDetails(request.accountDetails)) {
        return {
          success: false,
          error: 'Invalid bank account details',
        };
      }

      // In production, integrate with banking API (e.g., Stripe Connect, Wise API, etc.)
      // For now, simulate processing
      const simulateFailure = this.config.get('payout.simulateFailure', false);
      if (simulateFailure && Math.random() < 0.1) {
        throw new Error('Simulated bank transfer failure');
      }

      // Simulate API call delay
      await this.delay(1000);

      // Generate transaction ID
      const transactionId = `BANK-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      this.logger.log(`Bank transfer successful: ${transactionId}`);

      return {
        success: true,
        transactionId,
        metadata: {
          method: 'BANK_TRANSFER',
          accountNumber: this.maskAccountNumber(request.accountDetails.accountNumber),
          bankName: request.accountDetails.bankName,
          processedAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      this.logger.error(`Bank transfer failed for ${request.affiliateId}:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Bank transfer failed',
      };
    }
  }

  validateAccountDetails(details: any): boolean {
    if (!details) return false;

    const required = ['accountNumber', 'routingNumber', 'accountHolderName', 'bankName'];
    return required.every((field) => details[field] && details[field].length > 0);
  }

  getMethodName(): string {
    return 'Bank Transfer';
  }

  private maskAccountNumber(accountNumber: string): string {
    if (!accountNumber || accountNumber.length < 4) return '****';
    return '****' + accountNumber.slice(-4);
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
