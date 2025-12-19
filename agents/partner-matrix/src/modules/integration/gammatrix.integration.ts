import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class GammatrixIntegration {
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
