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
import { SkipTenantValidation } from '../../common/decorators/skip-tenant-validation.decorator';
import { Public } from '../../common/decorators/public.decorator';
import {
  TokenIntrospectDto,
  TokenIntrospectResponseDto,
} from './dto/token-introspect.dto';
import { TokenService } from '../token/token.service';
import { UserRepository } from '../identity/repositories/user.repository';
import { UserType, UserStatus } from '../identity/entities/user.entity';

@ApiTags('Internal API')
@ApiSecurity('internal-api-key')
@Controller('internal')
@Public()
@SkipTenantValidation()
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
   * Sync user from gammatrix-core
   * POST /api/v1/internal/users/sync
   * Creates or updates user with specified ID to ensure UUID consistency
   */
  @Post('users/sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sync user from external service',
    description: 'Create or update user with pre-generated UUID for cross-service consistency',
  })
  @ApiResponse({
    status: 200,
    description: 'User synced successfully',
  })
  async syncUser(
    @Body() dto: {
      id: string;
      email: string;
      username: string;
      passwordHash: string;
      type: 'player' | 'admin' | 'affiliate' | 'service';
      status: string;
      tenantId: string;
      metadata?: Record<string, any>;
    },
  ) {
    this.logger.log(`Syncing user from external service: ${dto.email} (${dto.id})`);

    // Check if user already exists by ID
    let user = await this.userRepository.findById(dto.id);

    // Map string type to enum
    const userType = UserType[dto.type.toUpperCase() as keyof typeof UserType] || UserType.PLAYER;
    const userStatus = UserStatus[dto.status.toUpperCase() as keyof typeof UserStatus] || UserStatus.ACTIVE;

    if (user) {
      // Update existing user
      user = await this.userRepository.update(dto.id, {
        email: dto.email,
        username: dto.username,
        passwordHash: dto.passwordHash,
        type: userType,
        status: userStatus,
        tenantId: dto.tenantId,
        metadata: dto.metadata,
      });
      this.logger.log(`User ${dto.id} updated via sync`);
    } else {
      // Check if email already exists with different ID
      const existingByEmail = await this.userRepository.findByEmail(dto.email, dto.tenantId);
      if (existingByEmail) {
        // Update the existing user's ID to match gammatrix
        await this.userRepository.delete(existingByEmail.id);
        this.logger.warn(`Deleted duplicate user ${existingByEmail.id} to sync with gammatrix ID ${dto.id}`);
      }

      // Create new user with specified ID
      user = await this.userRepository.create({
        id: dto.id,
        email: dto.email,
        username: dto.username,
        passwordHash: dto.passwordHash,
        type: userType,
        status: userStatus,
        tenantId: dto.tenantId,
        metadata: dto.metadata,
      });
      this.logger.log(`User ${dto.id} created via sync`);
    }

    return {
      success: true,
      id: user.id,
      email: user.email,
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
