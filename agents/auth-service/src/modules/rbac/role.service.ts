import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { AdminRoleRepository } from './repositories/admin-role.repository';
import { AdminRole, AVAILABLE_PERMISSIONS, DEFAULT_ROLES } from './entities/admin-role.entity';

export interface CreateRoleDto {
  name: string;
  description?: string;
  permissions: string[];
  tenantId: string;
}

export interface UpdateRoleDto {
  name?: string;
  description?: string;
  permissions?: string[];
  isActive?: boolean;
}

@Injectable()
export class RoleService implements OnModuleInit {
  private readonly logger = new Logger(RoleService.name);

  constructor(private readonly roleRepository: AdminRoleRepository) {}

  async onModuleInit() {
    await this.seedDefaultRoles();
  }

  async seedDefaultRoles(): Promise<void> {
    const globalTenantId = 'global';

    for (const [key, roleTemplate] of Object.entries(DEFAULT_ROLES)) {
      const existingRole = await this.roleRepository.findByName(roleTemplate.name, globalTenantId);

      if (!existingRole) {
        await this.roleRepository.create({
          tenantId: globalTenantId,
          name: roleTemplate.name,
          description: roleTemplate.description,
          permissions: roleTemplate.permissions,
          isSystem: roleTemplate.isSystem,
          isActive: true,
        });
        this.logger.log(`Created default role: ${roleTemplate.name}`);
      }
    }
  }

  async createRole(
    dto: CreateRoleDto,
    creatorId: string,
    creatorTenantId: string,
    isSuperAdmin: boolean,
  ): Promise<AdminRole> {
    // Validate tenant access
    if (!isSuperAdmin && dto.tenantId !== creatorTenantId) {
      throw new ForbiddenException('Cannot create roles for other tenants');
    }

    // Check if role name exists
    const exists = await this.roleRepository.existsByName(dto.name, dto.tenantId);
    if (exists) {
      throw new ConflictException(`Role "${dto.name}" already exists`);
    }

    // Validate permissions format
    this.validatePermissions(dto.permissions);

    const role = await this.roleRepository.create({
      tenantId: dto.tenantId,
      name: dto.name,
      description: dto.description,
      permissions: dto.permissions,
      isSystem: false,
      isActive: true,
      createdBy: creatorId,
    });

    this.logger.log(`Role created: ${dto.name} (${role.id}) by ${creatorId}`);
    return role;
  }

  async updateRole(
    roleId: string,
    dto: UpdateRoleDto,
    updaterId: string,
    updaterTenantId: string,
    isSuperAdmin: boolean,
  ): Promise<AdminRole> {
    const role = await this.roleRepository.findById(roleId);

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    // Check tenant access
    if (!isSuperAdmin && role.tenantId !== updaterTenantId && role.tenantId !== 'global') {
      throw new ForbiddenException('Cannot update roles from other tenants');
    }

    // System roles cannot be modified by non-super admins
    if (role.isSystem && !isSuperAdmin) {
      throw new ForbiddenException('System roles cannot be modified');
    }

    // Super admin CAN modify system role permissions (for platform customization)
    // This allows restricting tenant_admin from accessing games, aggregators, etc.

    // Check name conflict if changing name
    if (dto.name && dto.name !== role.name) {
      const exists = await this.roleRepository.existsByName(dto.name, role.tenantId, roleId);
      if (exists) {
        throw new ConflictException(`Role "${dto.name}" already exists`);
      }
    }

    // Validate permissions if provided
    if (dto.permissions) {
      this.validatePermissions(dto.permissions);
    }

    const updated = await this.roleRepository.update(roleId, {
      ...dto,
      permissions: dto.permissions || role.permissions,
    });

    this.logger.log(`Role updated: ${roleId} by ${updaterId}`);
    return updated;
  }

  async deleteRole(
    roleId: string,
    deleterId: string,
    deleterTenantId: string,
    isSuperAdmin: boolean,
  ): Promise<{ message: string }> {
    const role = await this.roleRepository.findById(roleId);

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    // System roles cannot be deleted
    if (role.isSystem) {
      throw new ForbiddenException('System roles cannot be deleted');
    }

    // Check tenant access
    if (!isSuperAdmin && role.tenantId !== deleterTenantId) {
      throw new ForbiddenException('Cannot delete roles from other tenants');
    }

    await this.roleRepository.delete(roleId);
    this.logger.log(`Role deleted: ${roleId} by ${deleterId}`);

    return { message: 'Role deleted successfully' };
  }

  async getRole(roleId: string): Promise<AdminRole> {
    const role = await this.roleRepository.findById(roleId);
    if (!role) {
      throw new NotFoundException('Role not found');
    }
    return role;
  }

  async getRoles(tenantId: string, isSuperAdmin: boolean): Promise<AdminRole[]> {
    if (isSuperAdmin) {
      return this.roleRepository.findAll();
    }
    return this.roleRepository.findByTenant(tenantId, true);
  }

  async getAvailablePermissions(): Promise<Record<string, string[]>> {
    return AVAILABLE_PERMISSIONS;
  }

  async getRoleByName(name: string, tenantId: string): Promise<AdminRole | null> {
    // Try tenant-specific first, then global
    let role = await this.roleRepository.findByName(name, tenantId);
    if (!role) {
      role = await this.roleRepository.findByName(name, 'global');
    }
    return role;
  }

  /**
   * Get combined permissions for a list of role names
   * Used during login to include permissions in response
   */
  async getPermissionsForRoles(roleNames: string[], tenantId: string): Promise<string[]> {
    const permissions: Set<string> = new Set();

    // Role name mapping: user roles (snake_case) to DB role names
    const roleNameMap: Record<string, string> = {
      'super_admin': 'Super Admin',
      'tenant_admin': 'Tenant Admin',
      'admin': 'Admin',
      'support': 'Support',
      'finance': 'Finance',
      'compliance': 'Compliance',
    };

    for (const roleName of roleNames) {
      // Try mapped name first, then original
      const mappedName = roleNameMap[roleName.toLowerCase()] || roleName;
      let role = await this.getRoleByName(mappedName, tenantId);

      // Fallback: try original name
      if (!role && mappedName !== roleName) {
        role = await this.getRoleByName(roleName, tenantId);
      }

      if (role && role.permissions) {
        role.permissions.forEach((p) => permissions.add(p));
      }
    }

    return Array.from(permissions);
  }

  hasPermission(
    userPermissions: string[],
    requiredPermission: string,
  ): boolean {
    // Check for wildcard (super admin)
    if (userPermissions.includes('*:*')) {
      return true;
    }

    const [resource, action] = requiredPermission.split(':');

    // Exact match
    if (userPermissions.includes(requiredPermission)) {
      return true;
    }

    // Check for resource wildcard (e.g., "players:*")
    if (userPermissions.includes(`${resource}:*`)) {
      return true;
    }

    // Check for action in comma-separated list (e.g., "players:view,edit")
    for (const perm of userPermissions) {
      const [permResource, permActions] = perm.split(':');
      if (permResource === resource) {
        const actions = permActions.split(',');
        if (actions.includes(action) || actions.includes('*')) {
          return true;
        }
      }
    }

    return false;
  }

  hasAnyPermission(userPermissions: string[], requiredPermissions: string[]): boolean {
    return requiredPermissions.some((perm) => this.hasPermission(userPermissions, perm));
  }

  hasAllPermissions(userPermissions: string[], requiredPermissions: string[]): boolean {
    return requiredPermissions.every((perm) => this.hasPermission(userPermissions, perm));
  }

  computeEffectivePermissions(rolePermissions: string[], customPermissions?: string[]): string[] {
    const permissions = new Set<string>();

    // Add role permissions
    for (const perm of rolePermissions) {
      permissions.add(perm);
    }

    // Add custom permissions (user-specific overrides)
    if (customPermissions) {
      for (const perm of customPermissions) {
        permissions.add(perm);
      }
    }

    return Array.from(permissions);
  }

  private validatePermissions(permissions: string[]): void {
    const validResources = Object.keys(AVAILABLE_PERMISSIONS);

    for (const perm of permissions) {
      // Allow wildcards
      if (perm === '*:*') continue;

      const [resource, actions] = perm.split(':');

      // Check resource is valid
      if (!validResources.includes(resource)) {
        throw new BadRequestException(`Invalid resource: ${resource}`);
      }

      // Check actions (if not wildcard)
      if (actions !== '*') {
        const validActions = AVAILABLE_PERMISSIONS[resource as keyof typeof AVAILABLE_PERMISSIONS];
        const requestedActions = actions.split(',');

        for (const action of requestedActions) {
          if (!validActions.includes(action)) {
            throw new BadRequestException(
              `Invalid action "${action}" for resource "${resource}". Valid actions: ${validActions.join(', ')}`,
            );
          }
        }
      }
    }
  }
}
