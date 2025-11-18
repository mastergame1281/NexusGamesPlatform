import { Injectable } from '@nestjs/common';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class StripeProvider {
  async processPayment(transaction: Transaction, provider: PaymentProvider): Promise<any> {
    // Mock Stripe API call
    await this.simulateDelay(1000, 3000);

    // 95% success rate simulation
    const success = Math.random() < 0.95;

    if (success) {
      return {
        success: true,
        externalId: `stripe_${uuidv4()}`,
        metadata: {
          provider: 'stripe',
          paymentMethod: transaction.paymentMethod,
          processingTime: Date.now(),
        },
      };
    } else {
      const errorCodes = ['card_declined', 'insufficient_funds', 'expired_card', 'invalid_cvc'] as const;
      const errorMessages: Record<string, string> = {
        card_declined: 'Your card was declined',
        insufficient_funds: 'Insufficient funds in account',
        expired_card: 'Your card has expired',
        invalid_cvc: 'Invalid CVC code',
      };

      const errorCode = errorCodes[Math.floor(Math.random() * errorCodes.length)];

      return {
        success: false,
        errorCode,
        errorMessage: errorMessages[errorCode],
      };
    }
  }

  async verifyWebhook(signature: string, payload: any): Promise<boolean> {
    // Mock webhook verification
    return true;
  }

  async refund(externalId: string, amount: string): Promise<any> {
    await this.simulateDelay(500, 1500);

    return {
      success: true,
      refundId: `refund_${uuidv4()}`,
    };
  }

  private simulateDelay(min: number, max: number): Promise<void> {
    const delay = Math.floor(Math.random() * (max - min + 1)) + min;
    return new Promise(resolve => setTimeout(resolve, delay));
  }
}
