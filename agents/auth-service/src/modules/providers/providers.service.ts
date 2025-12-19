import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ProviderRegistry } from './provider-registry';
import { VerificationContext } from './adapters/base.adapter';

@Injectable()
export class ProvidersService {
  private readonly logger = new Logger(ProvidersService.name);

  constructor(private readonly providerRegistry: ProviderRegistry) {}

  /**
   * Verify request from external provider
   */
  async verifyProviderRequest(
    providerType: string,
    headers: Record<string, string | string[] | undefined>,
    body: any,
  ): Promise<VerificationContext> {
    const adapter = this.providerRegistry.getAdapter(providerType);

    if (!adapter) {
      this.logger.warn(`Unknown provider type: ${providerType}`);
      throw new BadRequestException(`Unknown provider type: ${providerType}`);
    }

    this.logger.debug(`Verifying ${providerType} request`);

    const result = await adapter.verifyRequest(headers, body);

    if (!result.valid) {
      this.logger.warn(`${providerType} verification failed: ${result.error}`);
    }

    return result;
  }

  /**
   * Generate signature for outgoing request to provider
   */
  generateProviderSignature(providerType: string, params: any): string {
    const adapter = this.providerRegistry.getAdapter(providerType);

    if (!adapter) {
      throw new BadRequestException(`Unknown provider type: ${providerType}`);
    }

    return adapter.generateSignature(params);
  }

  /**
   * Get list of registered providers
   */
  getRegisteredProviders(): string[] {
    return this.providerRegistry.getRegisteredProviders();
  }
}
