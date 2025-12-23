import {
  Controller,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiSecurity, ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';
import { TokenService, IntrospectionResult } from './token.service';
import { ServiceAuthGuard } from '../../common/guards/service-auth.guard';
import { Public } from '../../common/decorators/public.decorator';

class IntrospectTokenDto {
  @ApiProperty({ description: 'JWT token to introspect' })
  @IsString()
  @IsNotEmpty()
  token: string;
}

class GenerateServiceTokenDto {
  @ApiProperty({ description: 'Name of the service requesting a token' })
  @IsString()
  @IsNotEmpty()
  serviceName: string;
}

class RefreshTokenDto {
  @ApiProperty({ description: 'Refresh token' })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

/**
 * Internal Token Controller
 * Service-to-service endpoints for token management
 */
@ApiTags('Internal - Token')
@Controller('internal/tokens')
@Public()
@UseGuards(ServiceAuthGuard)
@ApiSecurity('internal-api-key')
export class TokenController {
  constructor(private readonly tokenService: TokenService) {}

  @Post('introspect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Introspect and validate a token' })
  async introspectToken(
    @Body() dto: IntrospectTokenDto,
  ): Promise<IntrospectionResult> {
    return this.tokenService.introspectToken(dto.token);
  }

  @Post('service')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate a service token for microservice communication' })
  async generateServiceToken(
    @Body() dto: GenerateServiceTokenDto,
  ): Promise<{ serviceToken: string }> {
    const serviceToken = await this.tokenService.generateServiceToken(
      dto.serviceName,
    );
    return { serviceToken };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token using refresh token' })
  async refreshToken(
    @Body() dto: RefreshTokenDto,
  ): Promise<{ accessToken: string }> {
    return this.tokenService.refreshAccessToken(dto.refreshToken);
  }
}
