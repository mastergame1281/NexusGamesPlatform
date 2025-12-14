import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PCIAuditService } from '../services/pci-audit.service';
import { PCIDataType, PCIAccessAction } from '../dto/pci.dto';

/**
 * PCI DSS Requirement 7: Restrict access to cardholder data by business need to know
 * Only authorized personnel can access cardholder data
 */
@Injectable()
export class PCIAccessGuard implements CanActivate {
  private readonly logger = new Logger(PCIAccessGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: PCIAuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Check if route requires PCI access control
    const requiredDataType = this.reflector.get<PCIDataType>(
      'pciDataType',
      context.getHandler(),
    );

    const requiredAction = this.reflector.get<PCIAccessAction>(
      'pciAction',
      context.getHandler(),
    );

    // If no PCI metadata, allow access
    if (!requiredDataType || !requiredAction) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Authentication required for PCI data access');
    }

    const tenantId = user.tenantId || request.headers['x-tenant-id'];
    const ipAddress = this.getClientIp(request);

    // PCI DSS: Validate user has appropriate role
    const hasAccess = this.validatePCIAccess(user, requiredDataType, requiredAction);

    if (!hasAccess) {
      // Log denied access
      await this.auditService.logAccess({
        tenantId,
        userId: user.id,
        userEmail: user.email,
        dataType: requiredDataType,
        action: requiredAction,
        ipAddress,
        accessGranted: false,
        denialReason: 'Insufficient permissions',
        metadata: {
          userRoles: user.roles,
          endpoint: request.url,
        },
      });

      this.logger.error(
        `[PCI ACCESS DENIED] User ${user.email} attempted to access ${requiredDataType} - Action: ${requiredAction}`,
      );

      throw new ForbiddenException(
        'Insufficient permissions for cardholder data access',
      );
    }

    // Log successful access
    await this.auditService.logAccess({
      tenantId,
      userId: user.id,
      userEmail: user.email,
      dataType: requiredDataType,
      action: requiredAction,
      ipAddress,
      accessGranted: true,
      metadata: {
        userRoles: user.roles,
        endpoint: request.url,
      },
    });

    return true;
  }

  /**
   * PCI DSS Requirement 7: Implement role-based access control
   */
  private validatePCIAccess(
    user: any,
    dataType: PCIDataType,
    action: PCIAccessAction,
  ): boolean {
    const roles = user.roles || [];

    // Super admin has all access
    if (roles.includes('SUPER_ADMIN')) {
      return true;
    }

    // Detokenization requires special permission
    if (action === PCIAccessAction.DETOKENIZE) {
      return (
        roles.includes('PCI_ADMIN') ||
        roles.includes('FINANCE_MANAGER') ||
        roles.includes('PAYMENT_PROCESSOR')
      );
    }

    // Tokenization allowed for payment roles
    if (action === PCIAccessAction.TOKENIZE) {
      return (
        roles.includes('PCI_ADMIN') ||
        roles.includes('FINANCE_MANAGER') ||
        roles.includes('PAYMENT_PROCESSOR') ||
        roles.includes('CASHIER')
      );
    }

    // Viewing/masking allowed for more roles
    if (action === PCIAccessAction.VIEW || action === PCIAccessAction.MASK) {
      return (
        roles.includes('PCI_ADMIN') ||
        roles.includes('FINANCE_MANAGER') ||
        roles.includes('PAYMENT_PROCESSOR') ||
        roles.includes('CASHIER') ||
        roles.includes('CUSTOMER_SUPPORT_MANAGER')
      );
    }

    // Processing allowed for payment roles
    if (action === PCIAccessAction.PROCESS) {
      return (
        roles.includes('PCI_ADMIN') ||
        roles.includes('PAYMENT_PROCESSOR') ||
        roles.includes('CASHIER')
      );
    }

    return false;
  }

  /**
   * Get client IP address for audit logging
   */
  private getClientIp(request: any): string {
    return (
      request.headers['x-forwarded-for']?.split(',')[0] ||
      request.headers['x-real-ip'] ||
      request.connection.remoteAddress ||
      request.socket.remoteAddress ||
      'unknown'
    );
  }
}

/**
 * Decorator to mark endpoints that access PCI data
 */
export const RequiresPCIAccess = (
  dataType: PCIDataType,
  action: PCIAccessAction,
) => {
  return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata('pciDataType', dataType, descriptor.value);
    Reflect.defineMetadata('pciAction', action, descriptor.value);
    return descriptor;
  };
};
