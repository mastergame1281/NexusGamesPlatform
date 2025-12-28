import { BadRequestException } from '@nestjs/common';

export class ProviderNotActiveException extends BadRequestException {
  constructor(providerCode: string, tenantId: string, status: string) {
    super({
      error: 'PROVIDER_NOT_ACTIVE',
      message: `Provider '${providerCode}' is ${status} for tenant '${tenantId}'. Please activate the provider.`,
      providerCode,
      tenantId,
      status,
    });
  }
}
