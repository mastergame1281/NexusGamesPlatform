import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service';

export interface GammatrixPlayerProfile {
  id: string;
  username: string;
  email: string;
  firstName?: string;
  lastName?: string;
  currency?: string;
  status?: string;
}

@Injectable()
export class GammatrixIntegration {
  private readonly logger = new Logger(GammatrixIntegration.name);
  private baseUrl: string;
  private apiKey: string;

  constructor(
    private http: HttpService,
    private config: ConfigService,
    private prisma: PrismaService,
  ) {
    this.baseUrl = this.config.get('integrations.gammatrixCore.url') || '';
    this.apiKey = this.config.get('integrations.gammatrixCore.apiKey') || '';
  }

  /**
   * Batch fetch player profiles from gammatrix-core.
   * Returns a Map of playerId -> profile for quick lookup.
   */
  async getPlayerProfiles(playerIds: string[]): Promise<Map<string, GammatrixPlayerProfile>> {
    const map = new Map<string, GammatrixPlayerProfile>();
    if (!playerIds.length || !this.baseUrl) return map;

    try {
      const response = await firstValueFrom(
        this.http.post(
          `${this.baseUrl}/api/v1/internal/players/batch`,
          { playerIds },
          {
            headers: {
              'X-Internal-Api-Key': this.apiKey,
              'Content-Type': 'application/json',
            },
            timeout: 5000,
          },
        ),
      );
      for (const player of response.data?.players || []) {
        map.set(player.id, player);
      }
    } catch (error) {
      this.logger.warn(`Failed to batch-fetch player profiles: ${error.message}`);
    }
    return map;
  }

  async handlePlayerRegistration(data: {
    tenantId: string;
    playerId: string;
    affiliateId?: string;
    affiliateCode?: string;
    clickId?: string;
  }) {
    // Find affiliate by ID or code within tenant
    let affiliateId = data.affiliateId;

    if (!affiliateId && data.affiliateCode) {
      const affiliate = await this.prisma.affiliate.findFirst({
        where: {
          code: data.affiliateCode,
          tenantId: data.tenantId,
        },
      });
      if (affiliate) {
        affiliateId = affiliate.id;
      }
    }

    if (!affiliateId) {
      return { success: false, error: 'Affiliate not found' };
    }

    // Create attribution with connect syntax
    await this.prisma.playerAttribution.create({
      data: {
        tenantId: data.tenantId,
        playerId: data.playerId,
        clickId: data.clickId || null,
        attributionType: 'LAST_CLICK',
        registrationDate: new Date(),
        attributionChain: [],
        affiliate: {
          connect: { id: affiliateId },
        },
      },
    });

    return { success: true };
  }
}
