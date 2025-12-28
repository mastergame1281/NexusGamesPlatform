import { BadRequestException } from '@nestjs/common';

export class InvalidCredentialsException extends BadRequestException {
  constructor(providerCode: string, details?: string) {
    super({
      error: 'INVALID_CREDENTIALS',
      message: `Invalid credentials for provider '${providerCode}'. ${details || 'Please check your configuration.'}`,
      providerCode,
    });
  }
}
