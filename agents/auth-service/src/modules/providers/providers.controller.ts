import {
  Controller,
  Post,
  Body,
  Headers,
  UseGuards,
  HttpCode,
  HttpStatus,
  Get,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiSecurity } from '@nestjs/swagger';
import { ProvidersService } from './providers.service';
import { ServiceAuthGuard } from '../../common/guards/service-auth.guard';
import { VerificationContext } from './adapters/base.adapter';

class VerifyProviderRequestDto {
  providerType: string;
  body: any;
}

/**
 * Provider Authentication Controller
 * Internal endpoints for provider verification
 */
@ApiTags('Internal - Providers')
@Controller('internal/providers')
@UseGuards(ServiceAuthGuard)
@ApiSecurity('internal-api-key')
export class ProvidersController {
  constructor(private readonly providersService: ProvidersService) {}

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify request from external provider' })
  async verifyProvider(
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() dto: VerifyProviderRequestDto,
  ): Promise<VerificationContext> {
    return this.providersService.verifyProviderRequest(
      dto.providerType,
      headers,
      dto.body,
    );
  }

  @Get('registered')
  @ApiOperation({ summary: 'Get list of registered providers' })
  async getRegisteredProviders(): Promise<{ providers: string[] }> {
    const providers = this.providersService.getRegisteredProviders();
    return { providers };
  }
}
