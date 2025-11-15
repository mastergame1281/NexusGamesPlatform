import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Provider } from '../provider/provider.entity';
import { BaseProviderAdapter } from './base-adapter';
import { PragmaticAdapter } from './pragmatic-adapter';
import { EvolutionAdapter } from './evolution-adapter';

@Injectable()
export class AdapterService {
  private adapters: Map<string, BaseProviderAdapter> = new Map();

  constructor(
    private httpService: HttpService,
    @InjectRepository(Provider)
    private providerRepository: Repository<Provider>
  ) {}

  async initializeAdapters(): Promise<void> {
    const providers = await this.providerRepository.find({ where: { status: 'active' } });

    for (const provider of providers) {
      const adapter = this.createAdapter(provider);
      if (adapter) {
        try {
          await adapter.authenticate();
          this.adapters.set(provider.id, adapter);
          console.log(`Initialized adapter for ${provider.name}`);
        } catch (error) {
          console.error(`Failed to initialize ${provider.name}:`, error.message);
        }
      }
    }
  }

  getAdapter(providerId: string): BaseProviderAdapter {
    const adapter = this.adapters.get(providerId);
    if (!adapter) {
      throw new Error(`No adapter found for provider ${providerId}`);
    }
    return adapter;
  }

  private createAdapter(provider: Provider): BaseProviderAdapter | null {
    const config = {
      apiEndpoint: provider.apiEndpoint,
      apiKey: provider.apiKey,
      ...provider.config
    };

    switch (provider.code) {
      case 'PRAGMATIC':
        return new PragmaticAdapter(this.httpService, config);
      case 'EVOLUTION':
        return new EvolutionAdapter(this.httpService, config);
      // Add more providers
      default:
        console.warn(`No adapter implementation for ${provider.code}`);
        return null;
    }
  }

  async healthCheckAll(): Promise<Record<string, boolean>> {
    const results: Record<string, boolean> = {};

    for (const [providerId, adapter] of this.adapters.entries()) {
      results[providerId] = await adapter.healthCheck();
    }

    return results;
  }

  getCircuitStates(): Record<string, string> {
    const states: Record<string, string> = {};

    for (const [providerId, adapter] of this.adapters.entries()) {
      states[providerId] = adapter.getCircuitState();
    }

    return states;
  }
}
