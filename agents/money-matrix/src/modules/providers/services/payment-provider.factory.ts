import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { TenantPaymentProvider, TenantProviderStatus } from '../entities/tenant-provider.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { EncryptionService } from '@common/services/encryption.service';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import { Pay2LocalProvider } from '../integrations/pay2local.provider';
import { APayProvider } from '../integrations/apay.provider';
import { JB007Provider } from '../integrations/jb007.provider';
import { NativePayProvider } from '../integrations/nativepay.provider';
import {
  ProviderNotConfiguredException,
  ProviderNotActiveException,
  InvalidCredentialsException,
} from '../exceptions';

export interface ProviderFactoryOptions {
  autoProvision?: boolean;
}

@Injectable()
export class PaymentProviderFactory {
  private readonly logger = new Logger(PaymentProviderFactory.name);

  constructor(
    @InjectRepository(TenantPaymentProvider)
    private readonly tenantProviderRepo: Repository<TenantPaymentProvider>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    private readonly encryptionService: EncryptionService,
    private readonly httpService: HttpService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  async createProvider<T>(
    tenantId: string,
    providerCode: string,
    options: ProviderFactoryOptions = {},
  ): Promise<T> {
    this.logger.log(
      `Creating provider '${providerCode}' for tenant '${tenantId}'`,
    );

    // Find tenant provider configuration
    let tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, provider: { code: providerCode } },
      relations: ['provider'],
    });

    // Auto-provision if not found
    if (!tenantProvider && options.autoProvision) {
      const provider = await this.providerRepo.findOne({
        where: { code: providerCode },
      });

      if (!provider) {
        throw new Error(`Provider '${providerCode}' not found in system`);
      }

      tenantProvider = await this.tenantProviderRepo.save({
        tenantId,
        providerId: provider.id,
        status: TenantProviderStatus.PENDING_SETUP,
        credentials: {},
      });

      this.logger.warn(
        `Auto-provisioned ${providerCode} for tenant ${tenantId} with PENDING_SETUP status`,
      );

      throw new ProviderNotConfiguredException(providerCode, tenantId);
    }

    if (!tenantProvider) {
      throw new ProviderNotConfiguredException(providerCode, tenantId);
    }

    // Check if provider is active
    if (tenantProvider.status !== TenantProviderStatus.ACTIVE) {
      throw new ProviderNotActiveException(
        providerCode,
        tenantId,
        tenantProvider.status,
      );
    }

    // Decrypt credentials
    const credentials = this.decryptCredentials(
      (tenantProvider.credentials as Record<string, string>) || {},
    );

    // Instantiate provider based on code
    switch (providerCode) {
      case 'pay2local':
        return this.createPay2LocalProvider(credentials) as T;
      case 'apay':
        return this.createAPayProvider(credentials) as T;
      case 'jb007':
        return this.createJB007Provider(credentials) as T;
      case 'nativepay':
        return this.createNativePayProvider(credentials) as T;
      default:
        throw new Error(`Provider '${providerCode}' not supported by factory`);
    }
  }

  private decryptCredentials(
    encrypted: Record<string, string>,
  ): Record<string, string> {
    const decrypted: Record<string, string> = {};

    for (const [key, value] of Object.entries(encrypted)) {
      if (value) {
        try {
          decrypted[key] = this.encryptionService.decrypt(value);
        } catch (error) {
          this.logger.error(`Failed to decrypt credential '${key}': ${error.message}`);
          throw new InvalidCredentialsException('unknown', `Failed to decrypt ${key}`);
        }
      }
    }

    return decrypted;
  }

  private createPay2LocalProvider(credentials: Record<string, string>): Pay2LocalProvider {
    const { accessKey, publicKey, baseUrl, redirectUrl } = credentials;

    if (!accessKey || !publicKey || !baseUrl || !redirectUrl) {
      throw new InvalidCredentialsException(
        'pay2local',
        'Missing required credentials: accessKey, publicKey, baseUrl, redirectUrl',
      );
    }

    return new Pay2LocalProvider(
      { accessKey, publicKey, baseUrl, redirectUrl },
      this.httpService,
      this.circuitBreaker,
    );
  }

  private createJB007Provider(credentials: Record<string, string>): JB007Provider {
    const { apiKey, baseUrl, successUrl, cancelUrl } = credentials;

    if (!apiKey || !successUrl || !cancelUrl) {
      throw new InvalidCredentialsException(
        'jb007',
        'Missing required credentials: apiKey, successUrl, cancelUrl',
      );
    }

    return new JB007Provider(
      {
        apiKey,
        baseUrl: baseUrl || 'https://secure.jb007.cloud',
        successUrl,
        cancelUrl,
      },
      this.httpService,
      this.circuitBreaker,
    );
  }

  private createNativePayProvider(credentials: Record<string, string>): NativePayProvider {
    const { apiKey, merchantId, baseUrl, returnUrl, webhookSecret } = credentials;
    if (!apiKey || !merchantId || !returnUrl) {
      throw new InvalidCredentialsException(
        'nativepay',
        'Missing required credentials: apiKey, merchantId, returnUrl',
      );
    }
    return new NativePayProvider(
      {
        apiKey, merchantId,
        baseUrl: baseUrl || process.env.NATIVEPAY_BASE_URL || 'https://api.nativepay.com',
        returnUrl, webhookSecret,
      },
      this.httpService,
      this.circuitBreaker,
    );
  }

  private createAPayProvider(credentials: Record<string, string>): APayProvider {
    const { apiKey, projectId, baseUrl, returnUrl, webhookSecret } = credentials;

    if (!apiKey || !projectId || !returnUrl) {
      throw new InvalidCredentialsException(
        'apay',
        'Missing required credentials: apiKey, projectId, returnUrl',
      );
    }

    return new APayProvider(
      {
        apiKey,
        projectId,
        baseUrl: baseUrl || 'https://api.a-pay.one',
        returnUrl,
        webhookSecret,
      },
      this.httpService,
      this.circuitBreaker,
    );
  }
}
