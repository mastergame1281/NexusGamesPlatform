import { Injectable, NotFoundException, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, timeout, catchError, of } from 'rxjs';
import { TenantPaymentProvider, TenantProviderStatus, TenantProviderWithConfig } from '../entities/tenant-provider.entity';
import { PaymentProvider, ProviderStatus } from '../entities/provider.entity';
import { EncryptionService } from '@common/services/encryption.service';
import { EnableProviderDto, UpdateProviderConfigDto, ProviderFiltersDto } from '../dto/tenant-provider.dto';
import { ProviderConfigItem } from '../dto/bulk-enable-providers.dto';

@Injectable()
export class TenantProviderService {
  private readonly logger = new Logger(TenantProviderService.name);

  constructor(
    @InjectRepository(TenantPaymentProvider)
    private readonly tenantProviderRepo: Repository<TenantPaymentProvider>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    private readonly encryptionService: EncryptionService,
    private readonly httpService: HttpService,
  ) {}

  /**
   * Get all providers configured for a tenant
   */
  async findAll(tenantId: string, filters?: ProviderFiltersDto): Promise<TenantPaymentProvider[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const query = this.tenantProviderRepo.createQueryBuilder('tp')
      .leftJoinAndSelect('tp.provider', 'provider')
      .where('tp.tenantId = :tenantId', { tenantId });

    if (filters?.status) {
      query.andWhere('tp.status = :status', { status: filters.status });
    }

    if (filters?.type) {
      query.andWhere('provider.type = :type', { type: filters.type });
    }

    return query.orderBy('tp.priority', 'ASC').getMany();
  }

  /**
   * Get active providers for tenant (for player-facing operations)
   */
  async getActiveProviders(tenantId: string, options?: {
    currency?: string;
    country?: string;
    paymentMethod?: string;
  }): Promise<TenantProviderWithConfig[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const query = this.tenantProviderRepo.createQueryBuilder('tp')
      .leftJoinAndSelect('tp.provider', 'provider')
      .where('tp.tenantId = :tenantId', { tenantId })
      .andWhere('tp.status = :status', { status: TenantProviderStatus.ACTIVE })
      .andWhere('provider.status = :providerStatus', { providerStatus: ProviderStatus.ACTIVE });

    const tenantProviders = await query.orderBy('tp.priority', 'ASC').getMany();

    return tenantProviders
      .filter((tp) => this.matchesOptions(tp, options))
      .map((tp) => this.mergeProviderConfig(tp));
  }

  /**
   * Get a specific tenant provider configuration
   */
  async findOne(tenantId: string, providerId: string): Promise<TenantPaymentProvider> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId },
      relations: ['provider'],
    });

    if (!tenantProvider) {
      throw new NotFoundException('Provider not configured for this tenant');
    }

    return tenantProvider;
  }

  /**
   * Enable a provider for a tenant
   */
  async enableProvider(
    tenantId: string,
    providerId: string,
    config: EnableProviderDto,
  ): Promise<TenantPaymentProvider> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Verify provider exists globally
    const provider = await this.providerRepo.findOne({ where: { id: providerId } });
    if (!provider) {
      throw new NotFoundException('Provider not found in global catalog');
    }

    // Check if already configured
    const existing = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId },
    });

    if (existing) {
      throw new ConflictException('Provider already configured for this tenant');
    }

    // VALIDATE CREDENTIALS BEFORE SAVING (for Pay2Local)
    if (provider.code === 'pay2local' && config.credentials) {
      const validation = await this.validatePay2LocalCredentials(
        config.credentials as any,
      );

      if (!validation.valid) {
        throw new BadRequestException({
          error: 'CREDENTIAL_VALIDATION_FAILED',
          details: validation.error,
        });
      }
    }

    // Encrypt credentials if provided
    let encryptedCredentials: Record<string, string> | null = null;
    if (config.credentials && Object.keys(config.credentials).length > 0) {
      encryptedCredentials = this.encryptCredentials(config.credentials);
    }

    const tenantProvider = new TenantPaymentProvider();
    tenantProvider.tenantId = tenantId;
    tenantProvider.providerId = providerId;
    tenantProvider.status = encryptedCredentials
      ? TenantProviderStatus.ACTIVE
      : TenantProviderStatus.PENDING_SETUP;
    tenantProvider.credentials = encryptedCredentials as any;
    tenantProvider.depositFeePercent = config.depositFeePercent || null;
    tenantProvider.depositFeeFixed = config.depositFeeFixed || null;
    tenantProvider.withdrawalFeePercent = config.withdrawalFeePercent || null;
    tenantProvider.withdrawalFeeFixed = config.withdrawalFeeFixed || null;
    tenantProvider.minDeposit = config.minDeposit || null;
    tenantProvider.maxDeposit = config.maxDeposit || null;
    tenantProvider.minWithdrawal = config.minWithdrawal || null;
    tenantProvider.maxWithdrawal = config.maxWithdrawal || null;
    tenantProvider.dailyDepositLimit = config.dailyDepositLimit || null;
    tenantProvider.dailyWithdrawalLimit = config.dailyWithdrawalLimit || null;
    tenantProvider.enabledCurrencies = config.enabledCurrencies || null;
    tenantProvider.enabledCountries = config.enabledCountries || null;
    tenantProvider.enabledMethods = config.enabledMethods || null;
    tenantProvider.priority = config.priority || 100;
    tenantProvider.isDefault = config.isDefault || false;
    tenantProvider.metadata = config.metadata || null;
    tenantProvider.activatedAt = encryptedCredentials ? new Date() : null;

    // If setting as default, unset other defaults
    if (tenantProvider.isDefault) {
      await this.tenantProviderRepo.update(
        { tenantId, isDefault: true },
        { isDefault: false },
      );
    }

    const saved = await this.tenantProviderRepo.save(tenantProvider);
    this.logger.log(`Provider ${providerId} enabled for tenant ${tenantId}`);

    return saved;
  }

  /**
   * Update tenant provider configuration
   */
  async updateConfig(
    tenantId: string,
    providerId: string,
    updates: UpdateProviderConfigDto,
  ): Promise<TenantPaymentProvider> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId },
      relations: ['provider'],
    });

    if (!tenantProvider) {
      throw new NotFoundException('Provider not configured for this tenant');
    }

    // Handle credential updates
    if (updates.credentials && Object.keys(updates.credentials).length > 0) {
      // VALIDATE CREDENTIALS BEFORE SAVING (for Pay2Local)
      if (tenantProvider.provider.code === 'pay2local') {
        const validation = await this.validatePay2LocalCredentials(
          updates.credentials as any,
        );

        if (!validation.valid) {
          throw new BadRequestException({
            error: 'CREDENTIAL_VALIDATION_FAILED',
            details: validation.error,
          });
        }
      }

      tenantProvider.credentials = this.encryptCredentials(updates.credentials);
      if (tenantProvider.status === TenantProviderStatus.PENDING_SETUP) {
        tenantProvider.status = TenantProviderStatus.ACTIVE;
        tenantProvider.activatedAt = new Date();
      }
    }

    // Handle default flag
    if (updates.isDefault === true && !tenantProvider.isDefault) {
      await this.tenantProviderRepo.update(
        { tenantId, isDefault: true },
        { isDefault: false },
      );
    }

    // Apply updates (excluding credentials which we handled above)
    const { credentials, ...otherUpdates } = updates;
    Object.assign(tenantProvider, otherUpdates);

    const saved = await this.tenantProviderRepo.save(tenantProvider);
    this.logger.log(`Provider ${providerId} config updated for tenant ${tenantId}`);

    return saved;
  }

  /**
   * Disable a provider for a tenant
   */
  async disableProvider(tenantId: string, providerId: string): Promise<TenantPaymentProvider> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId },
    });

    if (!tenantProvider) {
      throw new NotFoundException('Provider not configured for this tenant');
    }

    tenantProvider.status = TenantProviderStatus.INACTIVE;
    const saved = await this.tenantProviderRepo.save(tenantProvider);
    this.logger.log(`Provider ${providerId} disabled for tenant ${tenantId}`);

    return saved;
  }

  /**
   * Re-enable a disabled provider
   */
  async activateProvider(tenantId: string, providerId: string): Promise<TenantPaymentProvider> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId },
    });

    if (!tenantProvider) {
      throw new NotFoundException('Provider not configured for this tenant');
    }

    if (!tenantProvider.credentials) {
      throw new BadRequestException('Provider credentials not configured. Please add credentials first.');
    }

    tenantProvider.status = TenantProviderStatus.ACTIVE;
    tenantProvider.activatedAt = new Date();
    const saved = await this.tenantProviderRepo.save(tenantProvider);
    this.logger.log(`Provider ${providerId} activated for tenant ${tenantId}`);

    return saved;
  }

  /**
   * Remove provider configuration from tenant
   */
  async removeProvider(tenantId: string, providerId: string): Promise<void> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const result = await this.tenantProviderRepo.delete({ tenantId, providerId });
    if (result.affected === 0) {
      throw new NotFoundException('Provider not configured for this tenant');
    }

    this.logger.log(`Provider ${providerId} removed from tenant ${tenantId}`);
  }

  /**
   * Get provider credentials for processing (decrypted)
   */
  async getProviderCredentials(
    tenantId: string,
    providerId: string,
  ): Promise<Record<string, string>> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId, status: TenantProviderStatus.ACTIVE },
    });

    if (!tenantProvider || !tenantProvider.credentials) {
      throw new NotFoundException('Provider credentials not configured for this tenant');
    }

    return this.decryptCredentials(tenantProvider.credentials as Record<string, string>);
  }

  /**
   * Get default provider for tenant
   */
  async getDefaultProvider(tenantId: string): Promise<TenantPaymentProvider | null> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    return this.tenantProviderRepo.findOne({
      where: { tenantId, isDefault: true, status: TenantProviderStatus.ACTIVE },
      relations: ['provider'],
    });
  }

  /**
   * Set a provider as default for tenant
   */
  async setDefaultProvider(tenantId: string, providerId: string): Promise<TenantPaymentProvider> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId },
    });

    if (!tenantProvider) {
      throw new NotFoundException('Provider not configured for this tenant');
    }

    if (tenantProvider.status !== TenantProviderStatus.ACTIVE) {
      throw new BadRequestException('Only active providers can be set as default');
    }

    // Unset current default
    await this.tenantProviderRepo.update(
      { tenantId, isDefault: true },
      { isDefault: false },
    );

    // Set new default
    tenantProvider.isDefault = true;
    return this.tenantProviderRepo.save(tenantProvider);
  }

  /**
   * Get merged provider config (tenant overrides + global defaults)
   */
  getMergedConfig(tenantProvider: TenantPaymentProvider): TenantProviderWithConfig {
    return this.mergeProviderConfig(tenantProvider);
  }

  /**
   * Bulk enable and configure multiple providers for a tenant
   */
  async bulkEnableProviders(tenantId: string, configs: ProviderConfigItem[]): Promise<TenantPaymentProvider[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const results: TenantPaymentProvider[] = [];
    for (const config of configs) {
      const provider = await this.enableProvider(tenantId, config.providerId, {
        credentials: config.credentials,
        ...config.config,
      });
      if (config.isDefault) {
        await this.setDefaultProvider(tenantId, config.providerId);
      }
      results.push(provider);
    }

    this.logger.log(`Bulk enabled ${results.length} providers for tenant ${tenantId}`);
    return results;
  }

  /**
   * Validate Pay2Local credentials by testing authentication
   */
  async validatePay2LocalCredentials(credentials: {
    accessKey: string;
    publicKey: string;
    baseUrl: string;
    redirectUrl: string;
  }): Promise<{ valid: boolean; error?: string }> {
    try {
      // Make a test API call to verify credentials
      const headers = {
        'Content-Type': 'application/json',
        'X-Authorization-Access': credentials.accessKey,
        'X-Authorization-Public': credentials.publicKey,
      };

      // Try to check status with a dummy request ID (should authenticate but fail gracefully)
      const response = await firstValueFrom(
        this.httpService
          .post(
            `${credentials.baseUrl}/payment/status`,
            { request_id: 'validation-test' },
            { headers },
          )
          .pipe(
            timeout(10000),
            catchError((error) => {
              // Authentication errors will have 401/403 status
              if (error.response?.status === 401 || error.response?.status === 403) {
                throw new Error('Authentication failed');
              }
              // Other errors (404, 400 for dummy request) are acceptable
              // They indicate the credentials authenticated successfully
              return of({ data: { status: 'validated' } });
            }),
          ),
      );

      this.logger.log('Pay2Local credentials validated successfully');
      return { valid: true };
    } catch (error) {
      this.logger.error(`Pay2Local credential validation failed: ${error.message}`);
      return {
        valid: false,
        error: `Invalid access key or public key. Please check your Pay2Local merchant dashboard.`,
      };
    }
  }

  /**
   * Merge tenant config with global provider defaults
   */
  private mergeProviderConfig(tp: TenantPaymentProvider): TenantProviderWithConfig {
    const global = tp.provider;

    return {
      id: tp.id,
      providerId: tp.providerId,
      providerCode: global.code,
      providerName: global.name,
      providerType: global.type,
      status: tp.status,
      isDefault: tp.isDefault,
      priority: tp.priority,
      depositFeePercent: tp.depositFeePercent || global.depositFeePercent,
      depositFeeFixed: tp.depositFeeFixed || global.depositFeeFixed,
      withdrawalFeePercent: tp.withdrawalFeePercent || global.withdrawalFeePercent,
      withdrawalFeeFixed: tp.withdrawalFeeFixed || global.withdrawalFeeFixed,
      minDeposit: tp.minDeposit || global.minDepositAmount,
      maxDeposit: tp.maxDeposit || global.maxDepositAmount,
      minWithdrawal: tp.minWithdrawal || global.minWithdrawalAmount,
      maxWithdrawal: tp.maxWithdrawal || global.maxWithdrawalAmount,
      supportedCurrencies: tp.enabledCurrencies || global.supportedCurrencies,
      supportedCountries: tp.enabledCountries || global.supportedCountries,
      supportedMethods: tp.enabledMethods || global.supportedMethods,
    };
  }

  /**
   * Check if provider matches filtering options
   */
  private matchesOptions(
    tp: TenantPaymentProvider,
    options?: { currency?: string; country?: string; paymentMethod?: string },
  ): boolean {
    if (!options) return true;

    const config = this.mergeProviderConfig(tp);

    if (options.currency && !config.supportedCurrencies?.includes(options.currency)) {
      return false;
    }

    if (options.country && !config.supportedCountries?.includes(options.country)) {
      return false;
    }

    if (options.paymentMethod && !config.supportedMethods?.includes(options.paymentMethod)) {
      return false;
    }

    return true;
  }

  private encryptCredentials(credentials: Record<string, string>): Record<string, string> {
    const encrypted: Record<string, string> = {};
    for (const [key, value] of Object.entries(credentials)) {
      if (value) {
        encrypted[key] = this.encryptionService.encrypt(value);
      }
    }
    return encrypted;
  }

  private decryptCredentials(credentials: Record<string, string>): Record<string, string> {
    const decrypted: Record<string, string> = {};
    for (const [key, value] of Object.entries(credentials)) {
      if (value) {
        decrypted[key] = this.encryptionService.decrypt(value);
      }
    }
    return decrypted;
  }
}
