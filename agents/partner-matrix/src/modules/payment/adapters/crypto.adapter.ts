import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IPaymentAdapter, PaymentRequest, PaymentResponse } from './payment-adapter.interface';

@Injectable()
export class CryptoAdapter implements IPaymentAdapter {
  private readonly logger = new Logger(CryptoAdapter.name);

  constructor(private config: ConfigService) {}

  async processPayment(request: PaymentRequest): Promise<PaymentResponse> {
    try {
      this.logger.log(`Processing crypto payment for ${request.affiliateId}: ${request.amount} ${request.currency}`);

      // Validate account details
      if (!this.validateAccountDetails(request.accountDetails)) {
        return {
          success: false,
          error: 'Invalid crypto wallet address',
        };
      }

      // In production, integrate with crypto payment gateway
      // Examples: Coinbase Commerce, BitPay, CoinPayments, etc.

      const simulateFailure = this.config.get('payout.simulateFailure', false);
      if (simulateFailure && Math.random() < 0.1) {
        throw new Error('Simulated crypto payment failure');
      }

      // Simulate blockchain transaction
      await this.delay(2000); // Crypto transactions take longer

      // Generate transaction hash (in production, this comes from blockchain)
      const transactionId = `0x${Math.random().toString(16).substr(2, 64)}`;

      this.logger.log(`Crypto payment successful: ${transactionId}`);

      return {
        success: true,
        transactionId,
        metadata: {
          method: 'CRYPTO',
          network: request.accountDetails.network || 'ETHEREUM',
          walletAddress: this.maskWalletAddress(request.accountDetails.walletAddress),
          currency: request.accountDetails.cryptoCurrency || 'USDT',
          processedAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      this.logger.error(`Crypto payment failed for ${request.affiliateId}:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Crypto payment failed',
      };
    }
  }

  validateAccountDetails(details: any): boolean {
    if (!details || !details.walletAddress) return false;

    const address = details.walletAddress;

    // Basic validation for common address formats
    // Ethereum: 0x followed by 40 hex characters
    // Bitcoin: 26-35 alphanumeric characters
    const ethRegex = /^0x[a-fA-F0-9]{40}$/;
    const btcRegex = /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/;
    const btcBech32Regex = /^bc1[a-z0-9]{39,59}$/;

    return ethRegex.test(address) || btcRegex.test(address) || btcBech32Regex.test(address);
  }

  getMethodName(): string {
    return 'Cryptocurrency';
  }

  private maskWalletAddress(address: string): string {
    if (!address || address.length < 10) return '***';
    return address.slice(0, 6) + '...' + address.slice(-4);
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
