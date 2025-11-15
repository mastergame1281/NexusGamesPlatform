import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { Campaign, CampaignStatus } from '../entities/campaign.entity';
import { BonusService } from './bonus.service';
import { NotificationService } from './notification.service';

@Injectable()
export class CampaignService {
  constructor(
    @InjectRepository(Campaign)
    private campaignRepo: Repository<Campaign>,
    private bonusService: BonusService,
    private notificationService: NotificationService,
  ) {}

  async createCampaign(data: Partial<Campaign>): Promise<Campaign> {
    const campaign = this.campaignRepo.create(data);
    return this.campaignRepo.save(campaign);
  }

  async updateCampaign(id: string, data: Partial<Campaign>): Promise<Campaign> {
    await this.campaignRepo.update(id, data);
    const campaign = await this.getCampaign(id);
    return campaign;
  }

  async getCampaign(id: string): Promise<Campaign> {
    const campaign = await this.campaignRepo.findOne({ where: { id } });
    if (!campaign) throw new NotFoundException('Campaign not found');
    return campaign;
  }

  async getActiveCampaigns(tenantId: string): Promise<Campaign[]> {
    const now = new Date();
    return this.campaignRepo.find({
      where: {
        tenantId,
        status: CampaignStatus.ACTIVE,
        startDate: Between(new Date(0), now),
        endDate: Between(now, new Date('2100-01-01')),
      },
      order: { priority: 'DESC' },
    });
  }

  async assignPlayerToCampaign(
    playerId: string,
    campaignId: string,
    playerData: any,
  ): Promise<{ variantId?: string; bonusTemplateId?: string }> {
    const campaign = await this.getCampaign(campaignId);

    // Check eligibility
    if (!this.isPlayerEligible(playerData, campaign)) {
      throw new Error('Player not eligible for campaign');
    }

    // Check participant limits
    if (campaign.maxParticipants && campaign.participants >= campaign.maxParticipants) {
      throw new Error('Campaign participant limit reached');
    }

    // A/B testing variant assignment
    let selectedVariant: any = null;
    if (campaign.abTestConfig?.enabled) {
      selectedVariant = this.selectVariant(campaign.abTestConfig.variants);
    }

    // Update campaign stats
    await this.campaignRepo.update(campaignId, {
      participants: () => 'participants + 1',
      analytics: () => `
        jsonb_set(
          analytics,
          '{impressions}',
          (COALESCE((analytics->>'impressions')::int, 0) + 1)::text::jsonb
        )
      `,
    });

    // Track variant stats if A/B test
    if (selectedVariant) {
      await this.trackVariantAssignment(campaignId, selectedVariant.id);
    }

    // Award bonus if applicable
    const bonusTemplateId = selectedVariant?.bonusTemplateId ||
      campaign.bonusTemplates?.[0];

    if (bonusTemplateId) {
      await this.bonusService.awardBonus(playerId, bonusTemplateId, {
        campaignId,
        metadata: {
          variantId: selectedVariant?.id,
        },
      });
    }

    // Send notifications
    if (campaign.notificationConfig?.channels?.length) {
      await this.notificationService.sendCampaignNotification(
        playerId,
        campaign,
        selectedVariant,
      );
    }

    return {
      variantId: selectedVariant?.id,
      bonusTemplateId,
    };
  }

  async trackCampaignClick(campaignId: string, variantId?: string): Promise<void> {
    await this.campaignRepo.update(campaignId, {
      analytics: () => `
        jsonb_set(
          analytics,
          '{clicks}',
          (COALESCE((analytics->>'clicks')::int, 0) + 1)::text::jsonb
        )
      `,
    });

    if (variantId) {
      await this.trackVariantClick(campaignId, variantId);
    }
  }

  async trackCampaignConversion(
    campaignId: string,
    variantId?: string,
    revenue?: number,
  ): Promise<void> {
    const updateData: any = {
      analytics: () => `
        jsonb_set(
          jsonb_set(
            analytics,
            '{conversions}',
            (COALESCE((analytics->>'conversions')::int, 0) + 1)::text::jsonb
          ),
          '{revenue}',
          (COALESCE((analytics->>'revenue')::numeric, 0) + ${revenue || 0})::text::jsonb
        )
      `,
    };

    if (revenue) {
      updateData.analytics = () => `
        jsonb_set(
          analytics,
          '{revenue}',
          (COALESCE((analytics->>'revenue')::numeric, 0) + ${revenue})::text::jsonb
        )
      `;
    }

    await this.campaignRepo.update(campaignId, updateData);

    if (variantId) {
      await this.trackVariantConversion(campaignId, variantId, revenue);
    }
  }

  async getCampaignAnalytics(campaignId: string) {
    const campaign = await this.getCampaign(campaignId);
    const analytics = campaign.analytics || {};

    const impressions = analytics.impressions || 0;
    const clicks = analytics.clicks || 0;
    const conversions = analytics.conversions || 0;
    const revenue = analytics.revenue || 0;
    const spent = Number(campaign.spent);

    return {
      impressions,
      clicks,
      conversions,
      revenue,
      spent,
      ctr: impressions > 0 ? (clicks / impressions) * 100 : 0,
      conversionRate: clicks > 0 ? (conversions / clicks) * 100 : 0,
      roi: spent > 0 ? ((revenue - spent) / spent) * 100 : 0,
      costPerConversion: conversions > 0 ? spent / conversions : 0,
      variantStats: analytics.variantStats || {},
    };
  }

  async optimizeCampaign(campaignId: string): Promise<void> {
    const campaign = await this.getCampaign(campaignId);

    if (!campaign.abTestConfig?.enabled) return;

    const analytics = await this.getCampaignAnalytics(campaignId);
    const variantStats = analytics.variantStats;

    // Find best performing variant
    let bestVariant: any = null;
    let bestScore = -Infinity;

    for (const variant of campaign.abTestConfig.variants) {
      const stats = variantStats[variant.id] || {};
      const conversionRate = stats.conversions / (stats.impressions || 1);
      const score = conversionRate * (stats.revenue || 0);

      if (score > bestScore) {
        bestScore = score;
        bestVariant = variant;
      }
    }

    // Increase weight of best performing variant
    if (bestVariant) {
      const updatedVariants = campaign.abTestConfig.variants.map(v => {
        if (v.id === bestVariant.id) {
          return { ...v, weight: Math.min(v.weight * 1.2, 80) };
        }
        return { ...v, weight: v.weight * 0.95 };
      });

      // Normalize weights
      const totalWeight = updatedVariants.reduce((sum, v) => sum + v.weight, 0);
      const normalizedVariants = updatedVariants.map(v => ({
        ...v,
        weight: (v.weight / totalWeight) * 100,
      }));

      await this.campaignRepo.update(campaignId, {
        abTestConfig: {
          ...campaign.abTestConfig,
          variants: normalizedVariants,
        },
      });
    }
  }

  private isPlayerEligible(playerData: any, campaign: Campaign): boolean {
    const criteria = campaign.targetAudience;
    if (!criteria) return true;

    // VIP tier check
    if (criteria.vipTiers?.length && !criteria.vipTiers.includes(playerData.vipTier)) {
      return false;
    }

    // Country check
    if (criteria.countries?.length && !criteria.countries.includes(playerData.country)) {
      return false;
    }

    if (criteria.excludedCountries?.includes(playerData.country)) {
      return false;
    }

    // Additional checks can be added here

    return true;
  }

  private selectVariant(variants: any[]): any {
    const random = Math.random() * 100;
    let cumulativeWeight = 0;

    for (const variant of variants) {
      cumulativeWeight += variant.weight;
      if (random <= cumulativeWeight) {
        return variant;
      }
    }

    return variants[0];
  }

  private async trackVariantAssignment(campaignId: string, variantId: string): Promise<void> {
    await this.campaignRepo.update(campaignId, {
      analytics: () => `
        jsonb_set(
          COALESCE(analytics, '{}'::jsonb),
          '{variantStats,${variantId},impressions}',
          (COALESCE((analytics->'variantStats'->'${variantId}'->>'impressions')::int, 0) + 1)::text::jsonb
        )
      `,
    });
  }

  private async trackVariantClick(campaignId: string, variantId: string): Promise<void> {
    await this.campaignRepo.update(campaignId, {
      analytics: () => `
        jsonb_set(
          analytics,
          '{variantStats,${variantId},clicks}',
          (COALESCE((analytics->'variantStats'->'${variantId}'->>'clicks')::int, 0) + 1)::text::jsonb
        )
      `,
    });
  }

  private async trackVariantConversion(
    campaignId: string,
    variantId: string,
    revenue?: number,
  ): Promise<void> {
    await this.campaignRepo.update(campaignId, {
      analytics: () => `
        jsonb_set(
          jsonb_set(
            analytics,
            '{variantStats,${variantId},conversions}',
            (COALESCE((analytics->'variantStats'->'${variantId}'->>'conversions')::int, 0) + 1)::text::jsonb
          ),
          '{variantStats,${variantId},revenue}',
          (COALESCE((analytics->'variantStats'->'${variantId}'->>'revenue')::numeric, 0) + ${revenue || 0})::text::jsonb
        )
      `,
    });
  }

  async scheduleCampaignStart(campaignId: string): Promise<void> {
    await this.campaignRepo.update(campaignId, {
      status: CampaignStatus.SCHEDULED,
    });
  }

  async activateCampaign(campaignId: string): Promise<void> {
    await this.campaignRepo.update(campaignId, {
      status: CampaignStatus.ACTIVE,
    });
  }

  async pauseCampaign(campaignId: string): Promise<void> {
    await this.campaignRepo.update(campaignId, {
      status: CampaignStatus.PAUSED,
    });
  }

  async completeCampaign(campaignId: string): Promise<void> {
    await this.campaignRepo.update(campaignId, {
      status: CampaignStatus.COMPLETED,
    });
  }
}
