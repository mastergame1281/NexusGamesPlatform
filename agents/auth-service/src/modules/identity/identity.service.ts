import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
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
import { RoleService } from '../rbac/role.service';
import { EmailVerificationService } from './services/email-verification.service';

export interface RegisterDto {
  email: string;
  password: string;
  username?: string;
  tenantId?: string;
  type?: 'PLAYER' | 'AFFILIATE' | 'ADMIN';
  currency?: string; // Allow currency at root level for convenience
  affiliateCode?: string; // Allow affiliateCode at root level for convenience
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
  tenantId?: string;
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
    private readonly roleService: RoleService,
    private readonly emailVerificationService: EmailVerificationService,
  ) {
    this.gammatrixUrl = this.configService.get('GAMMATRIX_URL', 'http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000');
    this.partnerMatrixUrl = this.configService.get('PARTNER_MATRIX_URL', 'http://partner-matrix-nexusgames-service.applications.svc.cluster.local:3000');
    this.internalApiKey = this.configService.get('INTERNAL_API_KEY', 'internal-api-key');
  }

  /**
   * Register new user with domain service integration (Saga Pattern)
   *
   * Steps:
   * 1. Create user in auth-service
   * 2. Create domain record in gammatrix-core/partner-matrix (with retry)
   * 3. On failure: compensate by deleting auth user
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

    // SAGA STEP 1: Create user in auth-service (source of truth)
    const user = await this.userRepository.create({
      email: dto.email,
      username: dto.username || dto.email.split('@')[0],
      passwordHash,
      tenantId,
      type: userType,
      roles,
      metadata: dto.metadata || {},
    });

    this.logger.log(`[SAGA] Step 1 complete: User created in auth-service: ${dto.email} (${user.id}) type=${dto.type}`);

    // SAGA STEP 2: Create domain-specific record with retry
    try {
      await this.createDomainRecordWithRetry(user.id, dto, tenantId, ip);
      this.logger.log(`[SAGA] Step 2 complete: Domain record created for ${user.id}`);
    } catch (error) {
      // SAGA COMPENSATION: Rollback auth user creation
      this.logger.error(`[SAGA] Step 2 failed: ${error.message}. Starting compensation...`);
      await this.compensateUserCreation(user.id, dto.email);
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

    this.logger.log(`[SAGA] Registration complete for ${dto.email}`);

    // Send verification email (fire and forget - don't block registration)
    this.emailVerificationService
      .sendVerificationOtp(user.id, user.email, tenantId)
      .catch((err) => {
        this.logger.warn(`Failed to send verification email: ${err.message}`);
      });

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        type: user.type,
        tenantId: user.tenantId,
        emailVerified: false,
      },
      message: 'Registration successful. Please check your email to verify your account.',
    };
  }

  /**
   * Compensate failed registration by deleting auth user
   */
  private async compensateUserCreation(userId: string, email: string): Promise<void> {
    try {
      await this.userRepository.delete(userId);
      this.logger.log(`[SAGA] Compensation successful: deleted auth user ${userId}`);
    } catch (compensationError) {
      // Critical: compensation failed, we have an orphaned user
      this.logger.error(
        `[SAGA] CRITICAL: Compensation failed for user ${userId} (${email}). ` +
        `Orphaned auth user exists. Error: ${compensationError.message}. ` +
        `Manual cleanup required or wait for reconciliation job.`
      );
      // Don't throw - let the original error propagate
    }
  }

  /**
   * Create domain record with retry logic
   */
  private async createDomainRecordWithRetry(
    userId: string,
    dto: RegisterDto,
    tenantId: string,
    ip: string,
    maxRetries = 3,
  ): Promise<void> {
    let lastError: Error;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.createDomainRecord(userId, dto, tenantId, ip);
        return; // Success
      } catch (error) {
        lastError = error;
        this.logger.warn(
          `[SAGA] Domain record creation attempt ${attempt}/${maxRetries} failed: ${error.message}`
        );

        if (attempt < maxRetries) {
          // Exponential backoff: 500ms, 1000ms, 2000ms
          const delay = Math.pow(2, attempt - 1) * 500;
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError;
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
        currency: dto.currency || dto.metadata?.currency || 'USD',
        affiliateCode: dto.affiliateCode || dto.metadata?.affiliateCode,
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

  /**
   * Fetch affiliate details from partner-matrix
   */
  private async getAffiliateDetails(userId: string, tenantId: string) {
    const headers = { 'X-Internal-Api-Key': this.internalApiKey };

    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.partnerMatrixUrl}/api/v1/internal/affiliates/${userId}?tenantId=${tenantId}`,
          { headers, timeout: 5000 },
        ),
      );

      return {
        id: response.data.id,
        code: response.data.code,
        companyName: response.data.companyName,
        type: response.data.type,
        status: response.data.status,
      };
    } catch (error) {
      this.logger.error(
        `Failed to fetch affiliate details from partner-matrix: ${error.message}`,
      );
      throw error;
    }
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
   * Login user with account lockout protection
   */
  async login(dto: LoginDto, ip: string, userAgent: string) {
    const tenantId = dto.tenantId || 'default';
    const MAX_FAILED_ATTEMPTS = 5;
    const LOCKOUT_DURATION_MINUTES = 30;

    // Find user by email (search in requested tenant first, then globally)
    let user = await this.userRepository.findByEmailOrUsername(
      dto.email,
      tenantId,
    );

    // If not found in specific tenant, try to find globally to provide better error
    if (!user && tenantId !== 'default') {
      user = await this.userRepository.findByIdentifierGlobally(dto.email);
      if (user && user.tenantId !== tenantId) {
        this.logger.warn(`Cross-tenant login attempt: ${dto.email} from tenant ${tenantId}, user belongs to ${user.tenantId}`);
        throw new ForbiddenException({
          message: 'Your account is registered on a different platform',
          code: 'TENANT_MISMATCH',
        });
      }
    }

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if account is locked
    const lockoutStatus = await this.userRepository.checkAccountLockout(user.id);
    if (lockoutStatus.isLocked) {
      this.logger.warn(`Locked account login attempt: ${dto.email} (locked for ${lockoutStatus.remainingMinutes} more minutes)`);
      throw new UnauthorizedException(
        `Account is locked due to multiple failed login attempts. Please try again in ${lockoutStatus.remainingMinutes} minutes or reset your password.`,
      );
    }

    // Validate tenant isolation (reject if user's tenant doesn't match requested tenant)
    if (user.tenantId !== 'default' && tenantId !== 'default' && user.tenantId !== tenantId) {
      this.logger.warn(`Tenant mismatch: user ${user.id} (tenant: ${user.tenantId}) attempted login from tenant ${tenantId}`);
      throw new ForbiddenException({
        message: 'Your account is registered on a different platform',
        code: 'TENANT_MISMATCH',
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      // Increment failed attempts and check for lockout
      const lockResult = await this.userRepository.incrementFailedLoginAttempts(
        user.id,
        MAX_FAILED_ATTEMPTS,
        LOCKOUT_DURATION_MINUTES,
      );

      this.logger.warn(`Failed login attempt for ${dto.email}: attempt ${lockResult.failedAttempts}/${MAX_FAILED_ATTEMPTS}`);

      if (lockResult.isLocked) {
        this.logger.warn(`Account locked: ${dto.email} after ${lockResult.failedAttempts} failed attempts`);
        throw new UnauthorizedException(
          `Account locked due to multiple failed login attempts. Please try again in ${LOCKOUT_DURATION_MINUTES} minutes or reset your password.`,
        );
      }

      throw new UnauthorizedException('Invalid credentials');
    }

    // Check email verification (after password check, before issuing tokens)
    if (!user.emailVerified) {
      throw new ForbiddenException({
        message: 'Please verify your email before logging in',
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
      });
    }

    // Check user status
    if (user.status !== 'active') {
      throw new UnauthorizedException(
        `Account is ${user.status}. Please contact support.`,
      );
    }

    // Reset failed attempts on successful login
    await this.userRepository.resetFailedLoginAttempts(user.id);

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

    this.logger.log(`User logged in: ${dto.email} (type: ${user.type})`);

    // If user is an affiliate, fetch affiliate details and return affiliate object
    if (user.type === UserType.AFFILIATE) {
      try {
        const affiliateDetails = await this.getAffiliateDetails(user.id, user.tenantId);

        return {
          ...tokens,
          affiliate: {
            id: affiliateDetails.id,
            code: affiliateDetails.code,
            companyName: affiliateDetails.companyName,
            type: affiliateDetails.type,
            status: affiliateDetails.status,
            tenantId: user.tenantId, // Include tenantId from user record
          },
        };
      } catch (error) {
        this.logger.error(`Failed to fetch affiliate details for ${user.id}: ${error.message}`);
        // Fallback to basic user info if affiliate fetch fails
        return {
          ...tokens,
          affiliate: {
            id: user.id,
            code: 'N/A',
            companyName: user.username,
            type: 'AFFILIATE',
            status: user.status,
            tenantId: user.tenantId,
          },
        };
      }
    }

    // For non-affiliate users (players), return user object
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
   * Admin Login - validates user is an admin type with account lockout protection
   */
  async adminLogin(dto: LoginDto, ip: string, userAgent: string) {
    const tenantId = dto.tenantId || 'default';
    const MAX_FAILED_ATTEMPTS = 5;
    const LOCKOUT_DURATION_MINUTES = 30;

    // Find user by email (search in requested tenant first, then globally)
    let user = await this.userRepository.findByEmailOrUsername(
      dto.email,
      tenantId,
    );

    // If not found in specific tenant, try to find globally to provide better error
    if (!user && tenantId !== 'default') {
      user = await this.userRepository.findByIdentifierGlobally(dto.email);
      if (user && user.tenantId !== tenantId) {
        this.logger.warn(`Cross-tenant admin login attempt: ${dto.email} from tenant ${tenantId}, user belongs to ${user.tenantId}`);
        throw new ForbiddenException({
          message: 'Your account is registered on a different platform',
          code: 'TENANT_MISMATCH',
        });
      }
    }

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if account is locked
    const lockoutStatus = await this.userRepository.checkAccountLockout(user.id);
    if (lockoutStatus.isLocked) {
      this.logger.warn(`Locked admin account login attempt: ${dto.email} (locked for ${lockoutStatus.remainingMinutes} more minutes)`);
      throw new UnauthorizedException(
        `Account is locked due to multiple failed login attempts. Please try again in ${lockoutStatus.remainingMinutes} minutes or contact your administrator.`,
      );
    }

    // Verify user is an admin
    if (user.type !== 'admin') {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Validate tenant isolation (reject if user's tenant doesn't match requested tenant)
    // Super admins (tenantId = 'default') can access any tenant
    if (user.tenantId !== 'default' && tenantId !== 'default' && user.tenantId !== tenantId) {
      this.logger.warn(`Admin tenant mismatch: user ${user.id} (tenant: ${user.tenantId}) attempted login from tenant ${tenantId}`);
      throw new ForbiddenException({
        message: 'Your account is registered on a different platform',
        code: 'TENANT_MISMATCH',
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      // Increment failed attempts and check for lockout
      const lockResult = await this.userRepository.incrementFailedLoginAttempts(
        user.id,
        MAX_FAILED_ATTEMPTS,
        LOCKOUT_DURATION_MINUTES,
      );

      this.logger.warn(`Failed admin login attempt for ${dto.email}: attempt ${lockResult.failedAttempts}/${MAX_FAILED_ATTEMPTS}`);

      if (lockResult.isLocked) {
        this.logger.warn(`Admin account locked: ${dto.email} after ${lockResult.failedAttempts} failed attempts`);
        throw new UnauthorizedException(
          `Account locked due to multiple failed login attempts. Please try again in ${LOCKOUT_DURATION_MINUTES} minutes or contact your administrator.`,
        );
      }

      throw new UnauthorizedException('Invalid credentials');
    }

    // Check user status
    if (user.status !== 'active') {
      throw new UnauthorizedException(
        `Account is ${user.status}. Please contact support.`,
      );
    }

    // Reset failed attempts on successful login
    await this.userRepository.resetFailedLoginAttempts(user.id);

    // Update last login
    await this.userRepository.updateLastLogin(user.id, ip);

    // Issue tokens
    const tokens = await this.tokenService.issueTokens({
      sub: user.id,
      email: user.email,
      type: user.type,
      tenantId: user.tenantId,
      roles: user.roles || ['admin'],
    });

    // Create session
    await this.sessionService.createSession(
      user.id,
      user.tenantId,
      userAgent,
      ip,
    );

    this.logger.log(`Admin logged in: ${dto.email}`);

    // Fetch permissions from user's roles
    let permissions: string[] = user.permissions || [];
    if (user.roles && user.roles.length > 0) {
      // Get permissions from role definitions
      const rolePermissions = await this.roleService.getPermissionsForRoles(
        user.roles,
        user.tenantId,
      );
      permissions = [...new Set([...permissions, ...rolePermissions])];
    }

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        type: user.type,
        roles: user.roles,
        permissions,
        tenantId: user.tenantId,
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
   * Get admin profile (with fields expected by admin portal)
   */
  async getAdminProfile(userId: string) {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Map role from roles array to singular role expected by frontend
    const roleMapping: Record<string, string> = {
      super_admin: 'SUPER_ADMIN',
      tenant_admin: 'TENANT_ADMIN',
      admin: 'ADMIN',
      support: 'SUPPORT',
      finance: 'FINANCE',
      compliance: 'COMPLIANCE',
      marketing: 'MARKETING',
      game_manager: 'GAME_MANAGER',
      readonly: 'READONLY',
    };

    // Get primary role (first match from priority order)
    let role = 'ADMIN';
    const rolePriority = ['super_admin', 'tenant_admin', 'admin', 'support', 'finance', 'compliance', 'marketing', 'game_manager', 'readonly'];
    for (const r of rolePriority) {
      if (user.roles?.includes(r)) {
        role = roleMapping[r] || r.toUpperCase();
        break;
      }
    }

    // Compute effective permissions from role + custom permissions
    let effectivePermissions: string[] = [];
    let roleName: string | null = null;

    // If user has roleId, get permissions from that role
    if (user.roleId) {
      try {
        const adminRole = await this.roleService.getRole(user.roleId);
        if (adminRole) {
          effectivePermissions = this.roleService.computeEffectivePermissions(
            adminRole.permissions,
            user.permissions,
          );
          roleName = adminRole.name;
        }
      } catch (e) {
        // Role not found, fall back to user's direct permissions
        this.logger.warn(`Role ${user.roleId} not found for user ${userId}`);
      }
    }

    // If no role-based permissions, use direct permissions or default based on role string
    if (effectivePermissions.length === 0) {
      if (user.permissions && user.permissions.length > 0) {
        effectivePermissions = user.permissions;
      } else {
        // Assign default permissions based on legacy role
        effectivePermissions = this.getDefaultPermissionsForRole(role);
      }
    }

    return {
      id: user.id,
      email: user.email,
      name: user.username, // Frontend expects 'name'
      role, // Frontend expects singular 'role'
      roleId: user.roleId, // Include roleId for frontend
      roleName: roleName || role.replace('_', ' '), // Human-readable role name
      roles: user.roles || [], // Also include roles array
      permissions: effectivePermissions, // Computed effective permissions
      tenantId: user.tenantId,
      status: user.status,
      emailVerified: user.emailVerified,
      mfaEnabled: user.mfaEnabled,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };
  }

  /**
   * Get default permissions based on legacy role string
   */
  private getDefaultPermissionsForRole(role: string): string[] {
    const defaults: Record<string, string[]> = {
      SUPER_ADMIN: ['*:*'],
      TENANT_ADMIN: [
        'dashboard:view', 'players:*', 'games:*', 'bonuses:*', 'campaigns:*',
        'financial:view,export', 'transactions:view,export', 'partners:*',
        'compliance:*', 'reports:*', 'aggregators:*', 'settings:*',
        'admin-users:*', 'roles:view,create,edit,delete', 'audit-logs:view,export',
      ],
      ADMIN: [
        'dashboard:view', 'players:view,edit', 'games:view,edit',
        'bonuses:view,create,edit', 'campaigns:view,create,edit',
        'financial:view', 'transactions:view', 'partners:view',
        'compliance:view', 'reports:view', 'aggregators:view',
        'settings:view', 'audit-logs:view',
      ],
      SUPPORT: [
        'dashboard:view', 'players:view,edit', 'transactions:view',
        'compliance:view', 'audit-logs:view',
      ],
      FINANCE: [
        'dashboard:view', 'financial:*', 'transactions:*',
        'reports:view,create,export', 'partners:view', 'audit-logs:view',
      ],
      COMPLIANCE: [
        'dashboard:view', 'players:view', 'compliance:*',
        'fraud-alerts:*', 'reports:view,export', 'audit-logs:view,export',
      ],
      MARKETING: [
        'dashboard:view', 'bonuses:*', 'campaigns:*', 'free-rounds:*',
        'players:view', 'reports:view',
      ],
      GAME_MANAGER: [
        'dashboard:view', 'games:*', 'aggregators:*',
        'free-rounds:view,create', 'reports:view',
      ],
      READONLY: [
        'dashboard:view', 'players:view', 'games:view', 'bonuses:view',
        'campaigns:view', 'financial:view', 'transactions:view',
        'partners:view', 'compliance:view', 'reports:view', 'audit-logs:view,export',
      ],
    };
    return defaults[role] || ['dashboard:view'];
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
