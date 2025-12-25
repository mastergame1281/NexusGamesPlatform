import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserRepository } from '../identity/repositories/user.repository';
import { User, UserType, UserStatus } from '../identity/entities/user.entity';
import { TokenService } from '../token/token.service';

export interface CreateAdminDto {
  email: string;
  password: string;
  username?: string;
  tenantId: string;
  role: 'TENANT_ADMIN' | 'SUPER_ADMIN' | 'ADMIN';
  permissions?: string[];
  metadata?: Record<string, any>;
}

export interface UpdateAdminDto {
  username?: string;
  status?: 'active' | 'inactive' | 'suspended';
  permissions?: string[];
  metadata?: Record<string, any>;
}

export interface AdminListFilters {
  tenantId?: string;
  status?: UserStatus;
  role?: string;
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly userRepository: UserRepository,
    private readonly tokenService: TokenService,
  ) {}

  /**
   * Create a new admin user
   * - SUPER_ADMIN can create any admin for any tenant
   * - TENANT_ADMIN can only create other TENANT_ADMINs for their own tenant
   */
  async createAdmin(
    dto: CreateAdminDto,
    creatorId: string,
    creatorRole: string,
    creatorTenantId: string,
  ): Promise<Omit<User, 'passwordHash'>> {
    // Validate permission to create this type of admin
    this.validateAdminCreationPermission(dto.role, creatorRole, dto.tenantId, creatorTenantId);

    // Check if email already exists for this tenant
    const existingUser = await this.userRepository.findByEmail(dto.email, dto.tenantId);
    if (existingUser) {
      throw new ConflictException('Email already registered for this tenant');
    }

    // Check username if provided
    if (dto.username) {
      const existingUsername = await this.userRepository.findByUsername(dto.username, dto.tenantId);
      if (existingUsername) {
        throw new ConflictException('Username already taken for this tenant');
      }
    }

    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, 10);

    // Map role to UserType and roles array
    const { type, roles } = this.mapRoleToTypeAndRoles(dto.role);

    // Create admin user
    const user = await this.userRepository.create({
      email: dto.email,
      username: dto.username || dto.email.split('@')[0],
      passwordHash,
      tenantId: dto.tenantId,
      type,
      roles,
      permissions: dto.permissions || this.getDefaultPermissions(dto.role),
      metadata: {
        ...dto.metadata,
        createdBy: creatorId,
        adminRole: dto.role,
      },
    });

    this.logger.log(`Admin created: ${dto.email} (${user.id}) role=${dto.role} tenant=${dto.tenantId} by ${creatorId}`);

    const { passwordHash: _, ...userWithoutPassword } = user;
    return userWithoutPassword as Omit<User, 'passwordHash'>;
  }

  /**
   * List admin users
   * - SUPER_ADMIN can list all admins
   * - TENANT_ADMIN can only list admins for their own tenant
   */
  async listAdmins(
    filters: AdminListFilters,
    requestorRole: string,
    requestorTenantId: string,
    page: number = 1,
    limit: number = 50,
  ): Promise<{ data: Omit<User, 'passwordHash'>[]; total: number; page: number; limit: number }> {
    // Tenant admins can only see their own tenant
    if (requestorRole !== 'SUPER_ADMIN' && requestorRole !== 'super_admin') {
      filters.tenantId = requestorTenantId;
    }

    const users = await this.findAdminUsers(filters);

    // Calculate pagination
    const total = users.length;
    const offset = (page - 1) * limit;
    const paginatedUsers = users.slice(offset, offset + limit);

    return {
      data: paginatedUsers.map(user => {
        const { passwordHash, ...userWithoutPassword } = user;
        return userWithoutPassword as Omit<User, 'passwordHash'>;
      }),
      total,
      page,
      limit,
    };
  }

  /**
   * Get admin by ID
   */
  async getAdmin(
    adminId: string,
    requestorRole: string,
    requestorTenantId: string,
  ): Promise<Omit<User, 'passwordHash'>> {
    const user = await this.userRepository.findById(adminId);

    if (!user) {
      throw new NotFoundException('Admin not found');
    }

    // Check if admin type
    if (user.type !== UserType.ADMIN) {
      throw new NotFoundException('Admin not found');
    }

    // Tenant admins can only see their own tenant's admins
    if (requestorRole !== 'SUPER_ADMIN' && requestorRole !== 'super_admin') {
      if (user.tenantId !== requestorTenantId) {
        throw new ForbiddenException('Access denied to admin from different tenant');
      }
    }

    const { passwordHash, ...userWithoutPassword } = user;
    return userWithoutPassword as Omit<User, 'passwordHash'>;
  }

  /**
   * Update admin user
   */
  async updateAdmin(
    adminId: string,
    dto: UpdateAdminDto,
    requestorId: string,
    requestorRole: string,
    requestorTenantId: string,
  ): Promise<Omit<User, 'passwordHash'>> {
    const user = await this.userRepository.findById(adminId);

    if (!user || user.type !== UserType.ADMIN) {
      throw new NotFoundException('Admin not found');
    }

    // Tenant admins can only update their own tenant's admins
    if (requestorRole !== 'SUPER_ADMIN' && requestorRole !== 'super_admin') {
      if (user.tenantId !== requestorTenantId) {
        throw new ForbiddenException('Cannot update admin from different tenant');
      }
      // Tenant admin cannot modify super_admin role users
      if (user.roles?.includes('super_admin') || user.roles?.includes('SUPER_ADMIN')) {
        throw new ForbiddenException('Cannot modify super admin users');
      }
    }

    // Update user
    const updatedUser = await this.userRepository.update(adminId, {
      ...dto,
      status: dto.status as UserStatus,
      metadata: {
        ...user.metadata,
        ...dto.metadata,
        lastModifiedBy: requestorId,
        lastModifiedAt: new Date().toISOString(),
      },
    });

    this.logger.log(`Admin updated: ${adminId} by ${requestorId}`);

    const { passwordHash, ...userWithoutPassword } = updatedUser;
    return userWithoutPassword as Omit<User, 'passwordHash'>;
  }

  /**
   * Reset admin password (by super admin)
   */
  async resetAdminPassword(
    adminId: string,
    newPassword: string,
    requestorId: string,
    requestorRole: string,
    requestorTenantId: string,
  ): Promise<{ message: string }> {
    const user = await this.userRepository.findById(adminId);

    if (!user || user.type !== UserType.ADMIN) {
      throw new NotFoundException('Admin not found');
    }

    // Tenant admins can only reset passwords for their own tenant
    if (requestorRole !== 'SUPER_ADMIN' && requestorRole !== 'super_admin') {
      if (user.tenantId !== requestorTenantId) {
        throw new ForbiddenException('Cannot reset password for admin from different tenant');
      }
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);

    await this.userRepository.update(adminId, {
      passwordHash,
      metadata: {
        ...user.metadata,
        passwordResetBy: requestorId,
        passwordResetAt: new Date().toISOString(),
      },
    });

    this.logger.log(`Admin password reset: ${adminId} by ${requestorId}`);

    return { message: 'Password reset successfully' };
  }

  /**
   * Deactivate admin
   */
  async deactivateAdmin(
    adminId: string,
    requestorId: string,
    requestorRole: string,
    requestorTenantId: string,
  ): Promise<{ message: string }> {
    const user = await this.userRepository.findById(adminId);

    if (!user || user.type !== UserType.ADMIN) {
      throw new NotFoundException('Admin not found');
    }

    // Prevent self-deactivation
    if (adminId === requestorId) {
      throw new BadRequestException('Cannot deactivate your own account');
    }

    // Tenant admins can only deactivate their own tenant's admins
    if (requestorRole !== 'SUPER_ADMIN' && requestorRole !== 'super_admin') {
      if (user.tenantId !== requestorTenantId) {
        throw new ForbiddenException('Cannot deactivate admin from different tenant');
      }
    }

    await this.userRepository.update(adminId, {
      status: UserStatus.INACTIVE,
      metadata: {
        ...user.metadata,
        deactivatedBy: requestorId,
        deactivatedAt: new Date().toISOString(),
      },
    });

    this.logger.log(`Admin deactivated: ${adminId} by ${requestorId}`);

    return { message: 'Admin deactivated successfully' };
  }

  // Private helper methods

  private validateAdminCreationPermission(
    targetRole: string,
    creatorRole: string,
    targetTenantId: string,
    creatorTenantId: string,
  ): void {
    const isSuperAdmin = creatorRole === 'SUPER_ADMIN' || creatorRole === 'super_admin';
    const isTenantAdmin = creatorRole === 'TENANT_ADMIN' || creatorRole === 'tenant_admin';

    // Only super admin can create super admins or global admins
    if ((targetRole === 'SUPER_ADMIN' || targetRole === 'ADMIN') && !isSuperAdmin) {
      throw new ForbiddenException('Only super admin can create super admin or global admin users');
    }

    // Tenant admins can only create tenant admins for their own tenant
    if (isTenantAdmin && targetTenantId !== creatorTenantId) {
      throw new ForbiddenException('Cannot create admin for a different tenant');
    }

    // Players/affiliates cannot create admins
    if (!isSuperAdmin && !isTenantAdmin) {
      throw new ForbiddenException('Insufficient permissions to create admin users');
    }
  }

  private mapRoleToTypeAndRoles(role: string): { type: UserType; roles: string[] } {
    switch (role) {
      case 'SUPER_ADMIN':
        return { type: UserType.ADMIN, roles: ['super_admin', 'admin', 'tenant_admin'] };
      case 'ADMIN':
        return { type: UserType.ADMIN, roles: ['admin', 'tenant_admin'] };
      case 'TENANT_ADMIN':
        return { type: UserType.ADMIN, roles: ['tenant_admin'] };
      default:
        return { type: UserType.ADMIN, roles: ['tenant_admin'] };
    }
  }

  private getDefaultPermissions(role: string): string[] {
    switch (role) {
      case 'SUPER_ADMIN':
        return ['*:*:global'];
      case 'ADMIN':
        return ['*:*:global'];
      case 'TENANT_ADMIN':
        return [
          'player:*:tenant',
          'bonus:*:tenant',
          'campaign:*:tenant',
          'report:*:tenant',
          'wallet:read:tenant',
          'game:*:tenant',
          'affiliate:*:tenant',
        ];
      default:
        return [];
    }
  }

  private async findAdminUsers(filters: AdminListFilters): Promise<User[]> {
    return this.userRepository.findByType(UserType.ADMIN, {
      tenantId: filters.tenantId,
      status: filters.status,
    });
  }
}
