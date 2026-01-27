import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { WhiteLabelClient } from '../../../clients/white-label.client';

export interface PostbackLinkConfig {
  playerSignupDomain: string;
  playerSignupPath: string;
  affiliateReferralDomain: string;
  affiliateReferralPath: string;
}

@Injectable()
export class PostbackConfigService {
  private readonly logger = new Logger(PostbackConfigService.name);

  constructor(
    private prisma: PrismaService,
    private whiteLabelClient: WhiteLabelClient,
  ) {}

  async getConfig(tenantId: string, affiliateId: string): Promise<PostbackLinkConfig> {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }

    // Get tenant config for domains
    const tenantConfig = await this.prisma.tenantAffiliateConfig.findUnique({
      where: { tenantId },
    });

    // Try to get domains from white-label-engine first
    let playerDomain = tenantConfig?.trackingDomain || null;
    let affiliateDomain: string | null = null;

    if (!playerDomain) {
      playerDomain = await this.whiteLabelClient.getPlayerDomain(tenantId);
    }

    // Get affiliate domain separately - don't fall back to player domain automatically
    affiliateDomain = await this.whiteLabelClient.getAffiliateDomain(tenantId);

    // Known tenant mappings as fallback - ensures correct domain separation
    const knownDomains: Record<string, { player: string; affiliate: string }> = {
      '3a5c9995-67fd-4804-944b-6a91bf4b7271': {
        player: 'https://www.goldplay.net',
        affiliate: 'https://affiliate.goldplay.net',
      },
    };

    // Apply known mappings if available and domains not resolved from white-label-engine
    if (knownDomains[tenantId]) {
      if (!playerDomain) {
        playerDomain = knownDomains[tenantId].player;
      }
      // Always use affiliate subdomain from known mappings if available
      // This fixes the bug where affiliate referral links incorrectly use player domain
      if (!affiliateDomain || affiliateDomain === playerDomain) {
        affiliateDomain = knownDomains[tenantId].affiliate;
      }
    }

    // Final fallback with automatic subdomain derivation
    const fallbackDomain = process.env.DEFAULT_PLAYER_DOMAIN || 'https://staging.mmmbet.xyz';
    playerDomain = playerDomain || fallbackDomain;

    // If affiliate domain still not set, derive from player domain
    if (!affiliateDomain || affiliateDomain === playerDomain) {
      affiliateDomain = this.deriveAffiliateDomain(playerDomain);
    }

    this.logger.debug(
      `Postback config for tenant ${tenantId}: player=${playerDomain}, affiliate=${affiliateDomain}`,
    );

    return {
      playerSignupDomain: playerDomain,
      playerSignupPath: '/register?ref={code}',
      affiliateReferralDomain: affiliateDomain,
      affiliateReferralPath: '/register?ref={code}',
    };
  }

  /**
   * Derive affiliate domain from player domain by replacing 'www.' with 'affiliate.'
   */
  private deriveAffiliateDomain(playerDomain: string): string {
    // Handle URLs with protocol
    if (playerDomain.includes('://')) {
      const url = new URL(playerDomain);
      if (url.hostname.startsWith('www.')) {
        url.hostname = url.hostname.replace('www.', 'affiliate.');
      } else {
        url.hostname = `affiliate.${url.hostname}`;
      }
      return url.toString().replace(/\/$/, ''); // Remove trailing slash
    }

    // Handle bare domains
    if (playerDomain.startsWith('www.')) {
      return playerDomain.replace('www.', 'affiliate.');
    }

    return `affiliate.${playerDomain}`;
  }
}
