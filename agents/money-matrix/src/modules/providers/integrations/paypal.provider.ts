import { Injectable } from '@nestjs/common';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class PayPalProvider {
  async processPayment(transaction: Transaction, provider: PaymentProvider): Promise<any> {
    await this.simulateDelay(1500, 4000);

    const success = Math.random() < 0.92;

    if (success) {
      return {
        success: true,
        externalId: `paypal_${uuidv4()}`,
        metadata: {
          provider: 'paypal',
          paymentMethod: transaction.paymentMethod,
          processingTime: Date.now(),
        },
      };
    } else {
      return {
        success: false,
        errorCode: 'PAYPAL_ERROR',
        errorMessage: 'PayPal transaction failed',
      };
    }
  }

  async verifyWebhook(signature: string, payload: any): Promise<boolean> {
    return true;
  }

  private simulateDelay(min: number, max: number): Promise<void> {
    const delay = Math.floor(Math.random() * (max - min + 1)) + min;
    return new Promise(resolve => setTimeout(resolve, delay));
  }
}
