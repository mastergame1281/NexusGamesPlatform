import { BadRequestException } from '@nestjs/common';

export class ProviderNotConfiguredException extends BadRequestException {
  constructor(providerCode: string, tenantId: string) {
    super({
      error: 'PROVIDER_NOT_CONFIGURED',
      message: `Provider '${providerCode}' is not configured for tenant '${tenantId}'. Please configure credentials via admin API.`,
      providerCode,
      tenantId,
    });
  }
}
