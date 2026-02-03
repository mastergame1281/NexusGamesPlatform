import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

export interface TenantDomain {
  id: string;
  tenantId: string;
  domain: string;
  isPrimary: boolean;
  isSubdomain: boolean;
  portalType: 'player' | 'affiliate' | 'admin';
  status: 'PENDING' | 'ACTIVE' | 'FAILED' | 'SUSPENDED';
}

@Injectable()
export class WhiteLabelClient {
  private readonly logger = new Logger(WhiteLabelClient.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeout: number;

  // Cache tenant domains for 5 minutes
  private domainCache = new Map<string, { domains: TenantDomain[]; expiresAt: number }>();
  private readonly CACHE_TTL = 5 * 60 * 1000;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.baseUrl = this.configService.get<string>('WHITE_LABEL_SERVICE_URL') ||
      'http://white-label-engine-nexusgames-service.applications.svc.cluster.local:3000';
    this.apiKey = this.configService.get<string>('INTERNAL_API_KEY') || 'nexusgames-internal-service-key-2024-secure';
    this.timeout = 5000;

    this.logger.log(`WhiteLabel Client initialized: ${this.baseUrl}`);
  }

  /**
   * Get tenant domains from white-label-engine
   */
  async getTenantDomains(tenantId: string): Promise<TenantDomain[]> {
    // Check cache first
    const cached = this.domainCache.get(tenantId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.domains;
    }

    try {
      const response = await firstValueFrom(
        this.httpService.get<TenantDomain[]>(
          `${this.baseUrl}/api/v1/tenants/${tenantId}/domains`,
          {
            headers: {
              'X-Internal-Api-Key': this.apiKey,
            },
            timeout: this.timeout,
          },
        ),
      );

      const domains = response.data || [];

      // Cache the result
      this.domainCache.set(tenantId, {
        domains,
        expiresAt: Date.now() + this.CACHE_TTL,
      });

      return domains;
    } catch (error) {
      this.logger.warn(`Failed to get tenant domains for ${tenantId}: ${error.message}`);
      return [];
    }
  }

  /**
   * Get primary player domain for a tenant
   */
  async getPlayerDomain(tenantId: string): Promise<string | null> {
    const domains = await this.getTenantDomains(tenantId);

    // Find primary player domain first
    const primaryPlayer = domains.find(d => d.portalType === 'player' && d.isPrimary && d.status === 'ACTIVE');
    if (primaryPlayer) {
      return `https://${primaryPlayer.domain}`;
    }

    // Fall back to any active player domain
    const anyPlayer = domains.find(d => d.portalType === 'player' && d.status === 'ACTIVE');
    if (anyPlayer) {
      return `https://${anyPlayer.domain}`;
    }

    return null;
  }

  /**
   * Get primary affiliate domain for a tenant
   */
  async getAffiliateDomain(tenantId: string): Promise<string | null> {
    const domains = await this.getTenantDomains(tenantId);

    // Find primary affiliate domain first
    const primaryAffiliate = domains.find(d => d.portalType === 'affiliate' && d.isPrimary && d.status === 'ACTIVE');
    if (primaryAffiliate) {
      return `https://${primaryAffiliate.domain}`;
    }

    // Fall back to any active affiliate domain
    const anyAffiliate = domains.find(d => d.portalType === 'affiliate' && d.status === 'ACTIVE');
    if (anyAffiliate) {
      return `https://${anyAffiliate.domain}`;
    }

    // If no affiliate-specific domain, use player domain
    return this.getPlayerDomain(tenantId);
  }

  /**
   * Get all active player domains for a tenant (used for affiliate link creation)
   */
  async getAllPlayerDomains(tenantId: string): Promise<string[]> {
    const domains = await this.getTenantDomains(tenantId);

    // Get all active player domains
    const playerDomains = domains
      .filter(d => d.portalType === 'player' && d.status === 'ACTIVE')
      .map(d => d.domain);

    // Sort so primary domain is first
    const primaryIndex = domains.findIndex(d => d.portalType === 'player' && d.isPrimary && d.status === 'ACTIVE');
    if (primaryIndex > 0) {
      const primary = playerDomains[primaryIndex];
      playerDomains.splice(primaryIndex, 1);
      playerDomains.unshift(primary);
    }

    return playerDomains;
  }
}
