import { Injectable, NestMiddleware, NotFoundException } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { DomainService } from '../modules/tenant/domain.service';
import { TenantService } from '../modules/tenant/tenant.service';
import { Tenant } from '../modules/tenant/entities/tenant.entity';

declare global {
  namespace Express {
    interface Request {
      tenant?: Tenant;
      tenantId?: string;
    }
  }
}

@Injectable()
export class TenantResolverMiddleware implements NestMiddleware {
  constructor(
    private domainService: DomainService,
    private tenantService: TenantService,
  ) {}

  async use(req: Request, res: Response, next: NextFunction) {
    // Skip for health checks and public routes
    if (req.path === '/health' || req.path.startsWith('/api/public')) {
      return next();
    }

    const hostname = req.hostname;
    let tenant: Tenant | null = null;

    // Try to resolve tenant from custom domain
    try {
      const customDomain = await this.domainService.findByDomain(hostname);
      if (customDomain && customDomain.dnsVerified) {
        tenant = await this.tenantService.findOne(customDomain.tenantId);
      }
    } catch {
      // Domain not found, continue to other resolution methods
    }

    // Try to resolve from subdomain (e.g., tenant.nexusgames.xyz)
    if (!tenant) {
      const baseDomainsEnv = process.env.BASE_DOMAINS || 'nexusgames.xyz,nexusgames.com';
      const baseDomains = baseDomainsEnv.split(',');

      for (const baseDomain of baseDomains) {
        if (hostname.endsWith(`.${baseDomain}`)) {
          const subdomain = hostname.replace(`.${baseDomain}`, '');
          try {
            tenant = await this.tenantService.findBySubdomain(subdomain);
            break;
          } catch {
            // Subdomain not found
          }
        }
      }
    }

    // Try from X-Tenant-ID header (for API calls)
    if (!tenant) {
      const tenantId = req.headers['x-tenant-id'] as string;
      if (tenantId) {
        try {
          tenant = await this.tenantService.findOne(tenantId);
        } catch {
          // Tenant not found
        }
      }
    }

    // Try from X-Tenant-Slug header
    if (!tenant) {
      const tenantSlug = req.headers['x-tenant-slug'] as string;
      if (tenantSlug) {
        try {
          tenant = await this.tenantService.findBySlug(tenantSlug);
        } catch {
          // Tenant not found
        }
      }
    }

    if (tenant) {
      if (!tenant.isActive) {
        return res.status(403).json({
          error: 'Tenant is not active',
          code: 'TENANT_INACTIVE',
        });
      }

      req.tenant = tenant;
      req.tenantId = tenant.id;
    }

    // Note: Not requiring tenant for all routes - some admin routes don't need it
    next();
  }
}
