import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { TokenService } from '../token/token.service';
import { SessionService } from '../session/session.service';
import { UserRepository } from './repositories/user.repository';
import { UserType } from './entities/user.entity';

export interface RegisterDto {
  email: string;
  password: string;
  username?: string;
  tenantId?: string;
}

export interface LoginDto {
  email: string;
  password: string;
}

@Injectable()
export class IdentityService {
  private readonly logger = new Logger(IdentityService.name);

  constructor(
    private readonly userRepository: UserRepository,
    private readonly tokenService: TokenService,
    private readonly sessionService: SessionService,
  ) {}

  /**
   * Register new user
   */
  async register(dto: RegisterDto, ip: string) {
    const tenantId = dto.tenantId || 'default';

    // Check if user already exists
    const existingUser = await this.userRepository.findByEmail(
      dto.email,
      tenantId,
    );
    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    // Check if username is taken
    if (dto.username) {
      const existingUsername = await this.userRepository.findByUsername(
        dto.username,
        tenantId,
      );
      if (existingUsername) {
        throw new ConflictException('Username already taken');
      }
    }

    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, 10);

    // Create user
    const user = await this.userRepository.create({
      email: dto.email,
      username: dto.username || dto.email.split('@')[0],
      passwordHash,
      tenantId,
      type: UserType.PLAYER,
      roles: ['player'],
      metadata: {},
    });

    this.logger.log(`User registered: ${dto.email}`);

    // TODO: Emit registration event for wallet creation, welcome email, etc.

    return {
      id: user.id,
      email: user.email,
      username: user.username,
      tenantId: user.tenantId,
    };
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
}
