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
    playerId: string;
    affiliateId: string;
    clickId: string;
  }) {
    // Create attribution
    await this.prisma.playerAttribution.create({
      data: {
        playerId: data.playerId,
        affiliateId: data.affiliateId,
        clickId: data.clickId,
        attributionType: 'LAST_CLICK',
        registrationDate: new Date(),
        attributionChain: [],
      },
    });

    return { success: true };
  }
}
