import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import * as bcrypt from 'bcrypt';
import { firstValueFrom } from 'rxjs';
import { TokenService } from '../token/token.service';
import { SessionService } from '../session/session.service';
import { UserRepository } from './repositories/user.repository';
import { UserType } from './entities/user.entity';

export interface RegisterDto {
  email: string;
  password: string;
  username?: string;
  tenantId?: string;
  type?: 'PLAYER' | 'AFFILIATE' | 'ADMIN';
  metadata?: {
    firstName?: string;
    lastName?: string;
    country?: string;
    currency?: string;
    affiliateCode?: string;
    companyName?: string;
    website?: string;
    referralCode?: string;
  };
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
}

@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);
  private readonly gammatrixUrl: string;
  private readonly partnerMatrixUrl: string;
  private readonly internalApiKey: string;

  constructor(
    private readonly userRepository: UserRepository,
    private readonly tokenService: TokenService,
    private readonly sessionService: SessionService,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {
    this.gammatrixUrl = this.configService.get('GAMMATRIX_URL', 'http://gammatrix-core:3000');
    this.partnerMatrixUrl = this.configService.get('PARTNER_MATRIX_URL', 'http://partner-matrix:3000');
    this.internalApiKey = this.configService.get('INTERNAL_API_KEY', 'internal-api-key');
  }

  /**
   * Register new user with domain service integration
   */
  async register(dto: RegisterDto, ip: string) {
    const tenantId = dto.tenantId || 'default';
    const userType = this.mapUserType(dto.type || 'PLAYER');
    const roles = this.getRolesForType(dto.type || 'PLAYER');

    // Check if user already exists
    const existingUser = await this.userRepository.findByEmail(dto.email, tenantId);
    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    // Check if username is taken
    if (dto.username) {
      const existingUsername = await this.userRepository.findByUsername(dto.username, tenantId);
      if (existingUsername) {
        throw new ConflictException('Username already taken');
      }
    }

    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, 10);

    // Create user in auth-service (source of truth)
    const user = await this.userRepository.create({
      email: dto.email,
      username: dto.username || dto.email.split('@')[0],
      passwordHash,
      tenantId,
      type: userType,
      roles,
      metadata: dto.metadata || {},
    });

    this.logger.log(`User registered in auth-service: ${dto.email} (${user.id}) type=${dto.type}`);

    // Call domain service to create domain-specific record
    try {
      await this.createDomainRecord(user.id, dto, tenantId, ip);
    } catch (error) {
      // Rollback: delete user from auth-service if domain creation fails
      this.logger.error(`Domain service creation failed, rolling back: ${error.message}`);
      await this.userRepository.delete(user.id);
      throw new BadRequestException(`Failed to create ${dto.type} profile: ${error.message}`);
    }

    // Issue tokens
    const tokens = await this.tokenService.issueTokens({
      sub: user.id,
      email: user.email,
      type: user.type,
      tenantId: user.tenantId,
      roles: user.roles || roles,
    });

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        type: user.type,
        tenantId: user.tenantId,
      },
    };
  }

  /**
   * Create domain-specific record in appropriate service
   */
  private async createDomainRecord(
    userId: string,
    dto: RegisterDto,
    tenantId: string,
    ip: string,
  ): Promise<void> {
    const headers = { 'X-Internal-Api-Key': this.internalApiKey };
    const type = dto.type || 'PLAYER';

    if (type === 'PLAYER') {
      const payload = {
        userId,
        email: dto.email,
        username: dto.username || dto.email.split('@')[0],
        tenantId,
        firstName: dto.metadata?.firstName,
        lastName: dto.metadata?.lastName,
        country: dto.metadata?.country,
        currency: dto.metadata?.currency || 'USD',
        affiliateCode: dto.metadata?.affiliateCode,
        registrationIp: ip,
      };

      this.logger.log(`Creating player in gammatrix-core: ${userId}`);
      await firstValueFrom(
        this.httpService.post(`${this.gammatrixUrl}/api/v1/internal/players`, payload, { headers }),
      );
    } else if (type === 'AFFILIATE') {
      const payload = {
        userId,
        email: dto.email,
        tenantId,
        companyName: dto.metadata?.companyName || dto.email.split('@')[0],
        website: dto.metadata?.website,
        referralCode: dto.metadata?.referralCode,
      };

      this.logger.log(`Creating affiliate in partner-matrix: ${userId}`);
      await firstValueFrom(
        this.httpService.post(`${this.partnerMatrixUrl}/api/v1/internal/affiliates`, payload, { headers }),
      );
    }
    // ADMIN users don't need domain records - they're auth-service only
  }

  private mapUserType(type: string): UserType {
    switch (type.toUpperCase()) {
      case 'AFFILIATE': return UserType.AFFILIATE;
      case 'ADMIN': return UserType.ADMIN;
      case 'SERVICE': return UserType.SERVICE;
      default: return UserType.PLAYER;
    }
  }

  private getRolesForType(type: string): string[] {
    switch (type.toUpperCase()) {
      case 'AFFILIATE': return ['affiliate'];
      case 'ADMIN': return ['admin'];
      case 'SERVICE': return ['service'];
      default: return ['player'];
    }
  }

  /**
   * Login user
   */
  async login(dto: LoginDto, ip: string, userAgent: string) {
    const tenantId = 'default'; // TODO: Extract from request context

    // Find user by email
    const user = await this.userRepository.findByEmailOrUsername(
      dto.email,
      tenantId,
    );

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check user status
    if (user.status !== 'active') {
      throw new UnauthorizedException(
        `Account is ${user.status}. Please contact support.`,
      );
    }

    // Update last login
    await this.userRepository.updateLastLogin(user.id, ip);

    // Issue tokens
    const tokens = await this.tokenService.issueTokens({
      sub: user.id,
      email: user.email,
      type: user.type,
      tenantId: user.tenantId,
      roles: user.roles || ['player'],
    });

    // Create session
    await this.sessionService.createSession(
      user.id,
      user.tenantId,
      userAgent,
      ip,
    );

    this.logger.log(`User logged in: ${dto.email}`);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
      },
    };
  }

  /**
   * Logout user
   */
  async logout(userId: string, token: string): Promise<void> {
    await this.sessionService.terminateAllUserSessions(userId);
    this.logger.log(`User logged out: ${userId}`);
  }

  /**
   * Get user profile
   */
  async getProfile(userId: string) {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return {
      id: user.id,
      email: user.email,
      username: user.username,
      type: user.type,
      status: user.status,
      emailVerified: user.emailVerified,
      mfaEnabled: user.mfaEnabled,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };
  }

  /**
   * Change user password
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );

    if (!isCurrentPasswordValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    // Validate new password is different
    const isSamePassword = await bcrypt.compare(
      dto.newPassword,
      user.passwordHash,
    );

    if (isSamePassword) {
      throw new BadRequestException(
        'New password must be different from current password',
      );
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(dto.newPassword, 10);

    // Update password
    await this.userRepository.update(userId, {
      passwordHash: newPasswordHash,
    });

    // Terminate all sessions to force re-login
    await this.sessionService.terminateAllUserSessions(userId);

    this.logger.log(`Password changed for user: ${userId}`);

    return { message: 'Password changed successfully' };
  }
}
