import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentProvider, ProviderStatus } from '../entities/provider.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { StripeProvider } from '../integrations/stripe.provider';
import { PayPalProvider } from '../integrations/paypal.provider';
import { CryptoProvider } from '../integrations/crypto.provider';
import { PaymentProviderFactory } from './payment-provider.factory';
import { Pay2LocalProvider } from '../integrations/pay2local.provider';
import { APayProvider } from '../integrations/apay.provider';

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
  private readonly logger = new Logger(ProviderService.name);
  private providers: Map<string, any>;

  constructor(
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    private readonly providerFactory: PaymentProviderFactory,
    private readonly stripeProvider: StripeProvider,
    private readonly paypalProvider: PayPalProvider,
    private readonly cryptoProvider: CryptoProvider,
  ) {
    this.initializeProviders();
  }

  private initializeProviders() {
    this.providers = new Map();
    this.providers.set('stripe', this.stripeProvider);
    this.providers.set('paypal', this.paypalProvider);
    this.providers.set('crypto', this.cryptoProvider);
    // Pay2Local is handled via factory - not in the map
  }

  async processPayment(transaction: Transaction, provider: PaymentProvider): Promise<PaymentResult> {
    let providerImpl;

    // Special handling for Pay2Local - use factory for tenant-specific instances
    if (provider.code === 'pay2local') {
      try {
        this.logger.log(`Creating tenant-specific Pay2Local provider for tenant ${transaction.tenantId}`);
        providerImpl = await this.providerFactory.createProvider<Pay2LocalProvider>(
          transaction.tenantId,
          'pay2local',
          { autoProvision: true },
        );
      } catch (error) {
        this.logger.error(`Failed to create Pay2Local provider: ${error.message}`);
        return {
          success: false,
          errorCode: error.error || 'PROVIDER_CONFIGURATION_ERROR',
          errorMessage: error.message || 'Failed to configure payment provider',
        };
      }
    // Special handling for A-Pay - use factory for tenant-specific instances
    } else if (provider.code === 'apay') {
      try {
        this.logger.log(`Creating tenant-specific A-Pay provider for tenant ${transaction.tenantId}`);
        providerImpl = await this.providerFactory.createProvider<APayProvider>(
          transaction.tenantId,
          'apay',
          { autoProvision: true },
        );
      } catch (error) {
        this.logger.error(`Failed to create A-Pay provider: ${error.message}`);
        return {
          success: false,
          errorCode: error.error || 'PROVIDER_CONFIGURATION_ERROR',
          errorMessage: error.message || 'Failed to configure payment provider',
        };
      }
    } else {
      providerImpl = this.providers.get(provider.code);
    }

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
    let providerImpl;

    // Special handling for Pay2Local - use factory for tenant-specific instances
    if (provider.code === 'pay2local') {
      try {
        this.logger.log(`Creating tenant-specific Pay2Local provider for refund (tenant ${originalTransaction.tenantId})`);
        providerImpl = await this.providerFactory.createProvider<Pay2LocalProvider>(
          originalTransaction.tenantId,
          'pay2local',
          { autoProvision: true },
        );
      } catch (error) {
        this.logger.error(`Failed to create Pay2Local provider for refund: ${error.message}`);
        return {
          success: false,
          errorCode: error.error || 'PROVIDER_CONFIGURATION_ERROR',
          errorMessage: error.message || 'Failed to configure payment provider',
        };
      }
    // Special handling for A-Pay - use factory for tenant-specific instances
    } else if (provider.code === 'apay') {
      try {
        this.logger.log(`Creating tenant-specific A-Pay provider for refund (tenant ${originalTransaction.tenantId})`);
        providerImpl = await this.providerFactory.createProvider<APayProvider>(
          originalTransaction.tenantId,
          'apay',
          { autoProvision: true },
        );
      } catch (error) {
        this.logger.error(`Failed to create A-Pay provider for refund: ${error.message}`);
        return {
          success: false,
          errorCode: error.error || 'PROVIDER_CONFIGURATION_ERROR',
          errorMessage: error.message || 'Failed to configure payment provider',
        };
      }
    } else {
      providerImpl = this.providers.get(provider.code);
    }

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

  /**
   * Submit H2H transaction for verification (Pay2Local p2p_agent mode)
   * Routes to the appropriate tenant-specific provider
   */
  async submitH2HTransaction(
    tenantId: string,
    providerCode: string,
    merchantPaymentId: string,
    transactionId: string,
    customerNumber?: string,
  ): Promise<{
    success: boolean;
    status?: string;
    data?: any;
    errorMessage?: string;
  }> {
    if (providerCode !== 'pay2local') {
      return {
        success: false,
        errorMessage: `H2H not supported for provider: ${providerCode}`,
      };
    }

    try {
      // Create tenant-specific Pay2Local provider
      this.logger.log(`Creating tenant-specific Pay2Local provider for H2H submit (tenant ${tenantId})`);
      const pay2localProvider = await this.providerFactory.createProvider<Pay2LocalProvider>(
        tenantId,
        'pay2local',
        { autoProvision: true },
      );

      return pay2localProvider.submitH2HTransaction(
        merchantPaymentId,
        transactionId,
        customerNumber,
      );
    } catch (error) {
      this.logger.error(`Failed to submit H2H transaction: ${error.message}`);
      return {
        success: false,
        errorMessage: error.message || 'Failed to submit H2H transaction',
      };
    }
  }
}
