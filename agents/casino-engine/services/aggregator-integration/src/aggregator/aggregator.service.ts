import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { BaseAggregatorAdapter, AggregatorConfig } from './base-aggregator.adapter';
import { GscAdapter } from './gsc/gsc.adapter';
import { GSC_ENDPOINTS } from './gsc/gsc.config';

export type AggregatorType = 'GSC';

@Injectable()
export class AggregatorService implements OnModuleInit {
  private readonly logger = new Logger(AggregatorService.name);
  private adapters: Map<AggregatorType, BaseAggregatorAdapter> = new Map();

  constructor(
    private httpService: HttpService,
    private configService: ConfigService
  ) {}

  async onModuleInit(): Promise<void> {
    await this.initializeAdapters();
  }

  async initializeAdapters(): Promise<void> {
    // Initialize GSC adapter with retry
    const gscConfig = this.getGscConfig();
    if (gscConfig) {
      const adapter = new GscAdapter(this.httpService, gscConfig);
      const maxRetries = 5;
      const retryDelayMs = 10000; // 10 seconds between retries

      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const isAuthenticated = await adapter.authenticate();

          if (isAuthenticated) {
            this.adapters.set('GSC', adapter);
            this.logger.log('GSC adapter initialized successfully');
            return;
          } else {
            this.logger.warn(`GSC adapter authentication failed (attempt ${attempt}/${maxRetries})`);
          }
        } catch (error) {
          this.logger.error(`Failed to initialize GSC adapter (attempt ${attempt}/${maxRetries})`, error);
        }

        if (attempt < maxRetries) {
          this.logger.log(`Retrying GSC adapter initialization in ${retryDelayMs / 1000}s...`);
          await new Promise(resolve => setTimeout(resolve, retryDelayMs));
        }
      }

      this.logger.error(`GSC adapter failed to initialize after ${maxRetries} attempts`);
    }
  }

  private getGscConfig(): AggregatorConfig | null {
    const operatorCode = this.configService.get<string>('GSC_OPERATOR_CODE');
    const secretKey = this.configService.get<string>('GSC_SECRET_KEY');

    if (!operatorCode || !secretKey) {
      this.logger.warn('GSC configuration missing, skipping GSC adapter');
      return null;
    }

    const environment = this.configService.get<'staging' | 'production'>('GSC_ENVIRONMENT', 'staging');
    const ipWhitelistStr = this.configService.get<string>('GSC_IP_WHITELIST', '');

    // Use explicit GSC_API_URL if provided, otherwise fall back to environment-based endpoint
    const defaultUrl = environment === 'production'
      ? GSC_ENDPOINTS.production
      : GSC_ENDPOINTS.staging;
    const operatorUrl = this.configService.get<string>('GSC_API_URL', defaultUrl);

    return {
      operatorCode,
      secretKey,
      operatorUrl,
      callbackUrl: this.configService.get<string>('GSC_CALLBACK_URL', ''),
      environment,
      defaultCurrency: this.configService.get<string>('GSC_DEFAULT_CURRENCY', 'USD'),
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'THB', 'IDR', 'VND', 'MYR', 'PHP'],
      ipWhitelist: ipWhitelistStr ? ipWhitelistStr.split(',').map(ip => ip.trim()) : [],
      timeout: 30000,
      circuitBreaker: {
        failureThreshold: 5,
        successThreshold: 2,
        timeout: 30000,
        resetTimeout: 60000
      }
    };
  }

  getAdapter(type: AggregatorType): BaseAggregatorAdapter {
    const adapter = this.adapters.get(type);
    if (!adapter) {
      throw new Error(`Adapter not found for aggregator: ${type}`);
    }
    return adapter;
  }

  getGscAdapter(): GscAdapter {
    return this.getAdapter('GSC') as GscAdapter;
  }

  hasAdapter(type: AggregatorType): boolean {
    return this.adapters.has(type);
  }

  async healthCheckAll(): Promise<Record<AggregatorType, boolean>> {
    const results: Record<string, boolean> = {};

    for (const [type, adapter] of this.adapters.entries()) {
      try {
        results[type] = await adapter.healthCheck();
      } catch (error) {
        results[type] = false;
        this.logger.error(`Health check failed for ${type}`, error);
      }
    }

    return results as Record<AggregatorType, boolean>;
  }

  getCircuitStates(): Record<AggregatorType, string> {
    const states: Record<string, string> = {};

    for (const [type, adapter] of this.adapters.entries()) {
      states[type] = adapter.getCircuitState();
    }

    return states as Record<AggregatorType, string>;
  }
}
