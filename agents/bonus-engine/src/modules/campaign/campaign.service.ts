import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Campaign, CampaignStatus } from './entities/campaign.entity';
import { CampaignVariant } from './entities/campaign-variant.entity';
import * as dayjs from 'dayjs';

@Injectable()
export class CampaignService {
  constructor(
    @InjectRepository(Campaign)
    private campaignRepo: Repository<Campaign>,
    @InjectRepository(CampaignVariant)
    private variantRepo: Repository<CampaignVariant>,
    private eventEmitter: EventEmitter2,
  ) {}

  async createCampaign(data: Partial<Campaign>): Promise<Campaign> {
    const campaign = this.campaignRepo.create(data);
    await this.campaignRepo.save(campaign);

    if (data.enableABTesting && data.variants) {
      const totalPercentage = data.variants.reduce((sum, v) => sum + (v.trafficPercentage || 0), 0);
      if (totalPercentage !== 100) {
        throw new BadRequestException('Variant traffic percentages must sum to 100');
      }
    }

    this.eventEmitter.emit('campaign.created', { campaignId: campaign.id });
    return campaign;
  }

  async findAll(filters?: { status?: CampaignStatus }): Promise<Campaign[]> {
    const query = this.campaignRepo.createQueryBuilder('campaign').leftJoinAndSelect('campaign.variants', 'variants');

    if (filters?.status) {
      query.where('campaign.status = :status', { status: filters.status });
    }

    return query.orderBy('campaign.createdAt', 'DESC').getMany();
  }

  async findOne(id: string): Promise<Campaign> {
    const campaign = await this.campaignRepo.findOne({
      where: { id },
      relations: ['variants'],
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    return campaign;
  }

  async updateCampaign(id: string, updates: Partial<Campaign>): Promise<Campaign> {
    const campaign = await this.findOne(id);
    Object.assign(campaign, updates);
    return this.campaignRepo.save(campaign);
  }

  async deleteCampaign(id: string): Promise<void> {
    const campaign = await this.findOne(id);
    await this.campaignRepo.remove(campaign);
    this.eventEmitter.emit('campaign.deleted', { campaignId: id });
  }

  async selectVariant(campaignId: string, playerId: string): Promise<CampaignVariant> {
    const campaign = await this.findOne(campaignId);

    if (!campaign.enableABTesting || !campaign.variants?.length) {
      return campaign.variants?.[0];
    }

    const hash = this.hashPlayerId(playerId);
    let cumulative = 0;

    for (const variant of campaign.variants) {
      cumulative += variant.trafficPercentage;
      if (hash <= cumulative) {
        return variant;
      }
    }

    return campaign.variants[campaign.variants.length - 1];
  }

  async trackImpression(variantId: string): Promise<void> {
    await this.variantRepo.increment({ id: variantId }, 'impressions', 1);
    await this.updateVariantMetrics(variantId);
  }

  async trackClick(variantId: string): Promise<void> {
    await this.variantRepo.increment({ id: variantId }, 'clicks', 1);
    await this.updateVariantMetrics(variantId);
  }

  async trackConversion(variantId: string): Promise<void> {
    await this.variantRepo.increment({ id: variantId }, 'conversions', 1);
    await this.updateVariantMetrics(variantId);
  }

  async getCampaignAnalytics(campaignId: string) {
    const campaign = await this.findOne(campaignId);

    const variantStats = campaign.variants?.map((v) => ({
      variantId: v.id,
      name: v.name,
      impressions: v.impressions,
      clicks: v.clicks,
      conversions: v.conversions,
      ctr: v.ctr,
      conversionRate: v.conversionRate,
      trafficPercentage: v.trafficPercentage,
    }));

    return {
      campaignId: campaign.id,
      name: campaign.name,
      status: campaign.status,
      totalImpressions: campaign.totalImpressions,
      totalClicks: campaign.totalClicks,
      totalConversions: campaign.totalConversions,
      conversionRate: campaign.conversionRate,
      budget: campaign.budget,
      spent: campaign.spent,
      roi: campaign.roi,
      variants: variantStats,
    };
  }

  async optimizeCampaign(campaignId: string): Promise<Campaign> {
    const campaign = await this.findOne(campaignId);

    if (!campaign.enableABTesting || !campaign.variants?.length) {
      return campaign;
    }

    const bestVariant = campaign.variants.reduce((best, current) =>
      current.conversionRate > best.conversionRate ? current : best,
    );

    const worstVariant = campaign.variants.reduce((worst, current) =>
      current.conversionRate < worst.conversionRate ? current : worst,
    );

    if (bestVariant.impressions >= 100 && worstVariant.impressions >= 100) {
      const difference = bestVariant.conversionRate - worstVariant.conversionRate;

      if (difference > 2.0) {
        worstVariant.trafficPercentage = Math.max(10, worstVariant.trafficPercentage - 10);
        bestVariant.trafficPercentage += 10;

        await this.variantRepo.save([bestVariant, worstVariant]);

        this.eventEmitter.emit('campaign.optimized', {
          campaignId,
          bestVariantId: bestVariant.id,
          worstVariantId: worstVariant.id,
        });
      }
    }

    return this.findOne(campaignId);
  }

  private async updateVariantMetrics(variantId: string): Promise<void> {
    const variant = await this.variantRepo.findOne({ where: { id: variantId } });
    if (!variant) return;

    if (variant.impressions > 0) {
      variant.ctr = (variant.clicks / variant.impressions) * 100;
      variant.conversionRate = (variant.conversions / variant.impressions) * 100;
      await this.variantRepo.save(variant);
    }

    await this.updateCampaignMetrics(variant.campaignId);
  }

  private async updateCampaignMetrics(campaignId: string): Promise<void> {
    const campaign = await this.findOne(campaignId);

    const totals = campaign.variants?.reduce(
      (acc, v) => ({
        impressions: acc.impressions + v.impressions,
        clicks: acc.clicks + v.clicks,
        conversions: acc.conversions + v.conversions,
      }),
      { impressions: 0, clicks: 0, conversions: 0 },
    );

    campaign.totalImpressions = totals.impressions;
    campaign.totalClicks = totals.clicks;
    campaign.totalConversions = totals.conversions;

    if (totals.impressions > 0) {
      campaign.conversionRate = (totals.conversions / totals.impressions) * 100;
    }

    await this.campaignRepo.save(campaign);
  }

  private hashPlayerId(playerId: string): number {
    let hash = 0;
    for (let i = 0; i < playerId.length; i++) {
      hash = (hash << 5) - hash + playerId.charCodeAt(i);
      hash = hash & hash;
    }
    return Math.abs(hash) % 100;
  }
}
