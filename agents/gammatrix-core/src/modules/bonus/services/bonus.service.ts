import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, LessThan } from 'typeorm';
import { BonusTemplate, BonusStatus, TriggerType } from '../entities/bonus-template.entity';
import { PlayerBonus, PlayerBonusStatus } from '../entities/player-bonus.entity';
import { WageringService } from './wagering.service';
import { NotificationService } from './notification.service';

@Injectable()
export class BonusService {
  constructor(
    @InjectRepository(BonusTemplate)
    private bonusTemplateRepo: Repository<BonusTemplate>,
    @InjectRepository(PlayerBonus)
    private playerBonusRepo: Repository<PlayerBonus>,
    private wageringService: WageringService,
    private notificationService: NotificationService,
  ) {}

  async createBonusTemplate(data: Partial<BonusTemplate>): Promise<BonusTemplate> {
    const template = this.bonusTemplateRepo.create(data);
    return this.bonusTemplateRepo.save(template);
  }

  async updateBonusTemplate(id: string, data: Partial<BonusTemplate>): Promise<BonusTemplate> {
    await this.bonusTemplateRepo.update(id, data);
    const template = await this.bonusTemplateRepo.findOne({ where: { id } });
    if (!template) throw new NotFoundException('Bonus template not found');
    return template;
  }

  async getBonusTemplate(id: string): Promise<BonusTemplate> {
    const template = await this.bonusTemplateRepo.findOne({ where: { id } });
    if (!template) throw new NotFoundException('Bonus template not found');
    return template;
  }

  async getActiveBonuses(tenantId: string): Promise<BonusTemplate[]> {
    const now = new Date();
    return this.bonusTemplateRepo.find({
      where: {
        tenantId,
        status: BonusStatus.ACTIVE,
        validFrom: LessThan(now),
        validUntil: MoreThan(now),
      },
      order: { priority: 'DESC', isFeatured: 'DESC' },
    });
  }

  async awardBonus(
    playerId: string,
    bonusTemplateId: string,
    options: {
      depositAmount?: number;
      campaignId?: string;
      metadata?: Record<string, any>;
    } = {},
  ): Promise<PlayerBonus> {
    const template = await this.getBonusTemplate(bonusTemplateId);

    // Validate template is active
    if (template.status !== BonusStatus.ACTIVE) {
      throw new BadRequestException('Bonus template is not active');
    }

    // Check eligibility
    await this.checkEligibility(playerId, template);

    // Check budget limits
    if (template.totalBudget && template.usedBudget >= template.totalBudget) {
      throw new BadRequestException('Bonus budget exhausted');
    }

    if (template.maxClaims && template.totalClaims >= template.maxClaims) {
      throw new BadRequestException('Maximum claims reached');
    }

    // Calculate bonus amount
    const bonusAmount = this.calculateBonusAmount(template, options.depositAmount);

    // Calculate wagering requirement
    const wageringRequirement = this.calculateWageringRequirement(
      template,
      bonusAmount,
      options.depositAmount,
    );

    // Create player bonus
    const playerBonus = this.playerBonusRepo.create({
      playerId,
      bonusTemplateId,
      campaignId: options.campaignId,
      status: PlayerBonusStatus.ACTIVE,
      bonusAmount,
      depositAmount: options.depositAmount || 0,
      currency: template.valueConfig.currency || 'USD',
      wageringRequirement,
      wageredAmount: 0,
      remainingWagering: wageringRequirement,
      wageringProgressPercent: 0,
      gameRestrictions: template.gameRestrictions,
      wageringConfig: template.wageringConfig,
      metadata: options.metadata,
      activatedAt: new Date(),
      expiresAt: new Date(Date.now() + template.wageringConfig.validityDays * 24 * 60 * 60 * 1000),
    });

    const savedBonus = await this.playerBonusRepo.save(playerBonus);

    // Update template stats
    await this.bonusTemplateRepo.update(template.id, {
      usedBudget: () => `used_budget + ${bonusAmount}`,
      totalClaims: () => 'total_claims + 1',
    });

    // Send notification
    await this.notificationService.sendBonusAwardedNotification(playerId, savedBonus);

    return savedBonus;
  }

  async getPlayerBonuses(
    playerId: string,
    status?: PlayerBonusStatus,
  ): Promise<PlayerBonus[]> {
    const where: any = { playerId };
    if (status) where.status = status;

    return this.playerBonusRepo.find({
      where,
      relations: ['bonusTemplate'],
      order: { createdAt: 'DESC' },
    });
  }

  async getPlayerActiveBonus(playerId: string): Promise<PlayerBonus | null> {
    return this.playerBonusRepo.findOne({
      where: {
        playerId,
        status: PlayerBonusStatus.WAGERING,
      },
      relations: ['bonusTemplate'],
    });
  }

  async cancelBonus(bonusId: string, reason: string): Promise<void> {
    await this.playerBonusRepo.update(bonusId, {
      status: PlayerBonusStatus.CANCELLED,
      cancelledAt: new Date(),
      cancellationReason: reason,
    });
  }

  async forfeitBonus(playerId: string, bonusId: string): Promise<void> {
    const bonus = await this.playerBonusRepo.findOne({
      where: { id: bonusId, playerId },
    });

    if (!bonus) throw new NotFoundException('Bonus not found');

    await this.playerBonusRepo.update(bonusId, {
      status: PlayerBonusStatus.FORFEITED,
      cancelledAt: new Date(),
    });
  }

  async expireBonuses(): Promise<void> {
    const now = new Date();
    await this.playerBonusRepo.update(
      {
        status: PlayerBonusStatus.WAGERING,
        expiresAt: LessThan(now),
      },
      {
        status: PlayerBonusStatus.EXPIRED,
      },
    );
  }

  private calculateBonusAmount(
    template: BonusTemplate,
    depositAmount?: number,
  ): number {
    const config = template.valueConfig;

    if (config.type === 'fixed') {
      return config.amount || 0;
    }

    if (config.type === 'percentage' && depositAmount) {
      const amount = (depositAmount * (config.percentage || 0)) / 100;
      return config.maxAmount ? Math.min(amount, config.maxAmount) : amount;
    }

    return 0;
  }

  private calculateWageringRequirement(
    template: BonusTemplate,
    bonusAmount: number,
    depositAmount?: number,
  ): number {
    const config = template.wageringConfig;
    let requirement = 0;

    if (config.wagerOnBonus) {
      requirement += bonusAmount * config.multiplier;
    }

    if (config.wagerOnDeposit && depositAmount) {
      requirement += depositAmount * config.multiplier;
    }

    return requirement;
  }

  private async checkEligibility(
    playerId: string,
    template: BonusTemplate,
  ): Promise<void> {
    const criteria = template.eligibilityCriteria;
    if (!criteria) return;

    // Check max usage per player
    if (criteria.maxUsagePerPlayer) {
      const usageCount = await this.playerBonusRepo.count({
        where: { playerId, bonusTemplateId: template.id },
      });

      if (usageCount >= criteria.maxUsagePerPlayer) {
        throw new BadRequestException('Maximum usage limit reached for this bonus');
      }
    }

    // Additional eligibility checks would go here
    // - VIP tier check
    // - Country check
    // - KYC verification
    // etc.
  }

  async getBonusStats(bonusTemplateId: string) {
    const template = await this.getBonusTemplate(bonusTemplateId);
    const bonuses = await this.playerBonusRepo.find({
      where: { bonusTemplateId },
    });

    return {
      totalClaims: template.totalClaims,
      usedBudget: template.usedBudget,
      remainingBudget: template.totalBudget
        ? template.totalBudget - template.usedBudget
        : null,
      completedCount: bonuses.filter(b => b.status === PlayerBonusStatus.COMPLETED).length,
      activeCount: bonuses.filter(b => b.status === PlayerBonusStatus.WAGERING).length,
      expiredCount: bonuses.filter(b => b.status === PlayerBonusStatus.EXPIRED).length,
      forfeitedCount: bonuses.filter(b => b.status === PlayerBonusStatus.FORFEITED).length,
      averageConversion: this.calculateAverageConversion(bonuses),
    };
  }

  private calculateAverageConversion(bonuses: PlayerBonus[]): number {
    const completed = bonuses.filter(b => b.status === PlayerBonusStatus.COMPLETED);
    if (completed.length === 0) return 0;

    const totalConverted = completed.reduce((sum, b) => sum + Number(b.convertedAmount), 0);
    return totalConverted / completed.length;
  }
}
