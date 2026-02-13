import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { SmsProvider } from './sms-provider.interface';

/**
 * Tenant SMS configuration
 * Defines which provider(s) a tenant uses for SMS delivery
 */
export interface TenantSmsConfig {
  /** Primary SMS provider name */
  primaryProvider: string;
  /** Fallback provider name (used if primary fails) */
  fallbackProvider?: string;
  /** Provider-specific overrides (e.g., sender ID per tenant) */
  providerOverrides?: Record<string, Record<string, string>>;
}

/**
 * SMS Provider Factory
 *
 * Resolves the correct SMS provider for a given tenant.
 * Supports multi-tenant provider routing with fallback.
 *
 * Providers are registered at runtime via registerProvider().
 * No providers are bundled - integrate by creating a provider
 * that implements the SmsProvider interface and registering it.
 */
@Injectable()
export class SmsProviderFactory {
  private readonly logger = new Logger(SmsProviderFactory.name);
  private readonly providers = new Map<string, SmsProvider>();
  private readonly tenantConfigs = new Map<string, TenantSmsConfig>();
  private defaultProviderName: string;

  constructor(private readonly config: ConfigService) {
    this.defaultProviderName = this.config.get<string>('sms.defaultProvider') || '';
    this.loadTenantConfigs();
  }

  /**
   * Register an SMS provider at runtime
   */
  registerProvider(provider: SmsProvider): void {
    this.providers.set(provider.getProviderName(), provider);
    this.logger.log(`Registered SMS provider: ${provider.getProviderName()}`);
  }

  /**
   * Get the primary SMS provider for a tenant
   * Falls back to default provider if tenant has no specific config
   */
  getProvider(tenantId?: string): SmsProvider | null {
    if (tenantId) {
      const tenantConfig = this.tenantConfigs.get(tenantId);
      if (tenantConfig) {
        const provider = this.providers.get(tenantConfig.primaryProvider);
        if (provider?.isConfigured()) {
          return provider;
        }
        this.logger.warn(
          `Primary provider '${tenantConfig.primaryProvider}' for tenant '${tenantId}' not configured, trying fallback`,
        );
      }
    }

    // Default provider
    if (this.defaultProviderName) {
      const defaultProvider = this.providers.get(this.defaultProviderName);
      if (defaultProvider?.isConfigured()) {
        return defaultProvider;
      }
    }

    // Try any configured provider
    for (const [name, provider] of this.providers) {
      if (provider.isConfigured()) {
        this.logger.warn(`Using available provider '${name}' as last resort`);
        return provider;
      }
    }

    this.logger.error('No SMS providers are registered or configured');
    return null;
  }

  /**
   * Get the fallback SMS provider for a tenant
   */
  getFallbackProvider(tenantId?: string): SmsProvider | null {
    if (tenantId) {
      const tenantConfig = this.tenantConfigs.get(tenantId);
      if (tenantConfig?.fallbackProvider) {
        const provider = this.providers.get(tenantConfig.fallbackProvider);
        if (provider?.isConfigured()) {
          return provider;
        }
      }
    }

    const primaryName = this.getProviderNameForTenant(tenantId);
    for (const [name, provider] of this.providers) {
      if (name !== primaryName && provider.isConfigured()) {
        return provider;
      }
    }

    return null;
  }

  /**
   * Get provider overrides for a tenant (e.g., sender ID)
   */
  getProviderOverrides(tenantId: string, providerName: string): Record<string, string> | undefined {
    const tenantConfig = this.tenantConfigs.get(tenantId);
    return tenantConfig?.providerOverrides?.[providerName];
  }

  /**
   * Get a specific provider by name
   */
  getProviderByName(name: string): SmsProvider | null {
    return this.providers.get(name) || null;
  }

  /**
   * List all registered providers and their status
   */
  listProviders(): Array<{ name: string; configured: boolean }> {
    return Array.from(this.providers.entries()).map(([name, provider]) => ({
      name,
      configured: provider.isConfigured(),
    }));
  }

  /**
   * Update tenant SMS configuration at runtime
   */
  updateTenantConfig(tenantId: string, config: TenantSmsConfig): void {
    this.tenantConfigs.set(tenantId, config);
    this.logger.log(
      `Updated SMS config for tenant '${tenantId}': primary=${config.primaryProvider}, fallback=${config.fallbackProvider || 'none'}`,
    );
  }

  private getProviderNameForTenant(tenantId?: string): string {
    if (tenantId) {
      const tenantConfig = this.tenantConfigs.get(tenantId);
      if (tenantConfig) {
        return tenantConfig.primaryProvider;
      }
    }
    return this.defaultProviderName;
  }

  /**
   * Load tenant SMS configurations from environment
   * Format: SMS_TENANT_{TENANT_ID}_PROVIDER=provider-name
   * Format: SMS_TENANT_{TENANT_ID}_FALLBACK=provider-name
   * Format: SMS_TENANT_{TENANT_ID}_SENDER_ID=SenderName
   */
  private loadTenantConfigs(): void {
    const tenants = ['goldplay', 'jb007'];

    for (const tenantId of tenants) {
      const envPrefix = `SMS_TENANT_${tenantId.toUpperCase()}`;
      const primaryProvider = this.config.get<string>(`${envPrefix}_PROVIDER`);
      const fallbackProvider = this.config.get<string>(`${envPrefix}_FALLBACK`);
      const senderId = this.config.get<string>(`${envPrefix}_SENDER_ID`);

      if (primaryProvider) {
        const overrides: Record<string, Record<string, string>> = {};
        if (senderId) {
          overrides[primaryProvider] = { senderId };
          if (fallbackProvider) {
            overrides[fallbackProvider] = { senderId };
          }
        }

        this.tenantConfigs.set(tenantId, {
          primaryProvider,
          fallbackProvider,
          providerOverrides: Object.keys(overrides).length > 0 ? overrides : undefined,
        });

        this.logger.log(
          `Loaded SMS config for tenant '${tenantId}': primary=${primaryProvider}, fallback=${fallbackProvider || 'none'}`,
        );
      }
    }
  }
}
