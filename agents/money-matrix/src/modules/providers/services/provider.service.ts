import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentProvider, ProviderStatus } from '../entities/provider.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { StripeProvider } from '../integrations/stripe.provider';
import { PayPalProvider } from '../integrations/paypal.provider';
import { CryptoProvider } from '../integrations/crypto.provider';
import { Pay2LocalProvider } from '../integrations/pay2local.provider';

interface PaymentResult {
  success: boolean;
  externalId?: string;
  redirectUrl?: string;
  errorCode?: string;
  errorMessage?: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class ProviderService {
  private providers: Map<string, any>;

  constructor(
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    private readonly stripeProvider: StripeProvider,
    private readonly paypalProvider: PayPalProvider,
    private readonly cryptoProvider: CryptoProvider,
    private readonly pay2localProvider: Pay2LocalProvider,
  ) {
    this.initializeProviders();
  }

  private initializeProviders() {
    this.providers = new Map();
    this.providers.set('stripe', this.stripeProvider);
    this.providers.set('paypal', this.paypalProvider);
    this.providers.set('crypto', this.cryptoProvider);
    this.providers.set('pay2local', this.pay2localProvider);
  }

  async processPayment(transaction: Transaction, provider: PaymentProvider): Promise<PaymentResult> {
    const providerImpl = this.providers.get(provider.code);

    if (!providerImpl) {
      return {
        success: false,
        errorCode: 'PROVIDER_NOT_IMPLEMENTED',
        errorMessage: `Provider ${provider.code} not implemented`,
      };
    }

    try {
      const result = await providerImpl.processPayment(transaction, provider);

      // Update provider statistics
      await this.updateProviderStats(provider.id, result.success);

      return result;
    } catch (error) {
      await this.updateProviderStats(provider.id, false);

      return {
        success: false,
        errorCode: 'PROVIDER_ERROR',
        errorMessage: error.message,
      };
    }
  }

  async createProvider(data: Partial<PaymentProvider>): Promise<PaymentProvider> {
    const provider = this.providerRepo.create(data);
    return this.providerRepo.save(provider);
  }

  async updateProvider(id: string, data: Partial<PaymentProvider>): Promise<PaymentProvider> {
    await this.providerRepo.update(id, data);
    const provider = await this.providerRepo.findOne({ where: { id } });
    if (!provider) {
      throw new Error(`Provider with id ${id} not found`);
    }
    return provider;
  }

  async deleteProvider(id: string): Promise<void> {
    await this.providerRepo.update(id, { isActive: false });
  }

  async getProviderById(id: string): Promise<PaymentProvider> {
    const provider = await this.providerRepo.findOne({ where: { id } });
    if (!provider) {
      throw new Error(`Provider with id ${id} not found`);
    }
    return provider;
  }

  async getAllProviders(): Promise<PaymentProvider[]> {
    return this.providerRepo.find({
      where: { isActive: true },
      order: { priority: 'ASC' },
    });
  }

  async getActiveProviders(): Promise<PaymentProvider[]> {
    return this.providerRepo.find({
      where: {
        isActive: true,
        status: ProviderStatus.ACTIVE,
      },
      order: { priority: 'ASC' },
    });
  }

  private async updateProviderStats(providerId: string, success: boolean): Promise<void> {
    const provider = await this.getProviderById(providerId);

    if (!provider) return;

    // Update success rate (simple moving average)
    const currentRate = parseFloat(provider.successRate);
    const newRate = success
      ? Math.min(100, currentRate + 0.1)
      : Math.max(0, currentRate - 0.5);

    await this.providerRepo.update(providerId, {
      successRate: newRate.toFixed(2),
    });
  }

  async resetDailyVolumes(): Promise<void> {
    await this.providerRepo.update({}, { dailyVolume: '0' });
  }

  async resetMonthlyVolumes(): Promise<void> {
    await this.providerRepo.update({}, { monthlyVolume: '0' });
  }

  /**
   * Process a refund with the provider
   */
  async processRefund(
    originalTransaction: Transaction,
    provider: PaymentProvider,
    amount: number,
  ): Promise<PaymentResult> {
    const providerImpl = this.providers.get(provider.code);

    if (!providerImpl) {
      return {
        success: false,
        errorCode: 'PROVIDER_NOT_IMPLEMENTED',
        errorMessage: `Provider ${provider.code} not implemented`,
      };
    }

    // Check if provider supports refunds
    if (providerImpl.processRefund) {
      try {
        const result = await providerImpl.processRefund(originalTransaction, provider, amount);
        return result;
      } catch (error) {
        return {
          success: false,
          errorCode: 'REFUND_ERROR',
          errorMessage: error.message,
        };
      }
    }

    // Fallback: provider doesn't have specific refund implementation
    // Process as a manual/generic refund
    return {
      success: true,
      externalId: `refund_${Date.now()}`,
      metadata: {
        manualRefund: true,
        originalTransactionId: originalTransaction.id,
        amount,
      },
    };
  }
}
