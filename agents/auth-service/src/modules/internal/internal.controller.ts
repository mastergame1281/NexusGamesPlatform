import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiSecurity } from '@nestjs/swagger';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import {
  TokenIntrospectDto,
  TokenIntrospectResponseDto,
} from './dto/token-introspect.dto';
import { TokenService } from '../token/token.service';
import { UserRepository } from '../identity/repositories/user.repository';

@ApiTags('Internal API')
@ApiSecurity('internal-api-key')
@Controller('internal')
@UseGuards(InternalApiKeyGuard)
export class InternalController {
  private readonly logger = new Logger(InternalController.name);

  constructor(
    private readonly tokenService: TokenService,
    private readonly userRepository: UserRepository,
  ) {}

  /**
   * Introspect JWT token for service-to-service validation
   * POST /api/v1/internal/tokens/introspect
   */
  @Post('tokens/introspect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Introspect JWT token',
    description:
      'Validate and decode JWT token for service-to-service authentication',
  })
  @ApiResponse({
    status: 200,
    description: 'Token introspection result',
    type: TokenIntrospectResponseDto,
  })
  async introspectToken(
    @Body() dto: TokenIntrospectDto,
  ): Promise<TokenIntrospectResponseDto> {
    this.logger.debug('Token introspection request received');

    try {
      // Verify and introspect the token
      const result = await this.tokenService.introspectToken(dto.token);

      if (!result.active) {
        return {
          valid: false,
          error: 'Token is not active',
        };
      }

      this.logger.debug(`Token valid for user: ${result.sub}`);

      return {
        valid: true,
        payload: {
          sub: result.sub,
          email: result.email,
          type: result.type as 'player' | 'admin' | 'affiliate' | 'service',
          tenantId: result.tenantId,
          roles: result.roles,
          permissions: result.permissions,
        },
      };
    } catch (error) {
      this.logger.warn(`Token validation failed: ${error.message}`);

      return {
        valid: false,
        error: error.message || 'Invalid token',
      };
    }
  }

  /**
   * Get user profile by ID
   * GET /api/v1/internal/users/:userId
   */
  @Get('users/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get user profile',
    description: 'Retrieve user profile for service-to-service operations',
  })
  @ApiResponse({
    status: 200,
    description: 'User profile',
  })
  @ApiResponse({
    status: 404,
    description: 'User not found',
  })
  async getUserProfile(@Param('userId') userId: string) {
    this.logger.debug(`Fetching profile for user: ${userId}`);

    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Return user profile without sensitive data
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      type: user.type,
      status: user.status,
      emailVerified: user.emailVerified,
      mfaEnabled: user.mfaEnabled,
      tenantId: user.tenantId,
      roles: user.roles,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };
  }

  /**
   * Health check for internal API
   * GET /api/v1/internal/health
   */
  @Get('health')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Internal API health check',
    description: 'Check if internal API is operational',
  })
  healthCheck() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
