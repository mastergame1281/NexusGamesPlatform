import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BonusTemplate, TemplateCategory } from './entities/bonus-template.entity';
import { Bonus, BonusType, BonusStatus } from './entities/bonus.entity';

@Injectable()
export class BonusTemplateService implements OnModuleInit {
  private readonly logger = new Logger(BonusTemplateService.name);

  constructor(
    @InjectRepository(BonusTemplate)
    private templateRepo: Repository<BonusTemplate>,
    @InjectRepository(Bonus)
    private bonusRepo: Repository<Bonus>,
  ) {}

  async onModuleInit() {
    await this.seedDefaultTemplates();
  }

  /**
   * Seed default bonus templates if none exist
   */
  private async seedDefaultTemplates(): Promise<void> {
    const count = await this.templateRepo.count();
    if (count > 0) {
      this.logger.debug('Templates already seeded');
      return;
    }

    const defaultTemplates: Partial<BonusTemplate>[] = [
      {
        name: 'Standard Welcome Bonus',
        description: '100% match bonus up to $500 with 35x wagering for new players',
        category: TemplateCategory.WELCOME,
        bonusType: BonusType.WELCOME,
        defaultConfig: {
          percentage: 100,
          minDeposit: 20,
          maxBonus: 500,
          wageringMultiplier: 35,
          validityDays: 30,
          gameContributions: { slots: 100, table_games: 10, live_casino: 10 },
        },
        termsTemplate: 'Minimum deposit: ${minDeposit}. Maximum bonus: ${maxBonus}. Wagering: ${wageringMultiplier}x. Valid for ${validityDays} days.',
      },
      {
        name: 'VIP Welcome Package',
        description: '200% match bonus up to $2000 with 25x wagering for VIP players',
        category: TemplateCategory.VIP,
        bonusType: BonusType.WELCOME,
        defaultConfig: {
          percentage: 200,
          minDeposit: 100,
          maxBonus: 2000,
          wageringMultiplier: 25,
          validityDays: 45,
          gameContributions: { slots: 100, table_games: 25, live_casino: 25 },
        },
        termsTemplate: 'VIP exclusive. Minimum deposit: ${minDeposit}. Maximum bonus: ${maxBonus}. Wagering: ${wageringMultiplier}x.',
      },
      {
        name: 'Weekend Reload',
        description: '50% reload bonus up to $200 every weekend',
        category: TemplateCategory.RETENTION,
        bonusType: BonusType.DEPOSIT,
        defaultConfig: {
          percentage: 50,
          minDeposit: 25,
          maxBonus: 200,
          wageringMultiplier: 25,
          validityDays: 7,
        },
        termsTemplate: 'Available Fri-Sun only. Minimum deposit: ${minDeposit}. Maximum bonus: ${maxBonus}.',
      },
      {
        name: 'Free Spins Tuesday',
        description: '50 free spins on featured slot with deposit',
        category: TemplateCategory.RETENTION,
        bonusType: BonusType.FREE_SPINS,
        defaultConfig: {
          minDeposit: 20,
          freeSpinsCount: 50,
          wageringMultiplier: 30,
          validityDays: 3,
        },
        termsTemplate: 'Available on Tuesdays. Minimum deposit: ${minDeposit}. ${freeSpinsCount} free spins. Wagering: ${wageringMultiplier}x on winnings.',
      },
      {
        name: 'Weekly Cashback',
        description: '10% cashback on weekly losses',
        category: TemplateCategory.RETENTION,
        bonusType: BonusType.CASHBACK,
        defaultConfig: {
          percentage: 10,
          maxBonus: 500,
          wageringMultiplier: 5,
          validityDays: 7,
        },
        termsTemplate: 'Calculated on net losses. Maximum cashback: ${maxBonus}. Wagering: ${wageringMultiplier}x.',
      },
      {
        name: 'Birthday Bonus',
        description: 'Special birthday bonus for loyal players',
        category: TemplateCategory.SEASONAL,
        bonusType: BonusType.DEPOSIT,
        defaultConfig: {
          percentage: 100,
          minDeposit: 10,
          maxBonus: 100,
          wageringMultiplier: 20,
          validityDays: 7,
        },
        termsTemplate: 'Valid during birthday week. Minimum deposit: ${minDeposit}. Maximum bonus: ${maxBonus}.',
      },
      {
        name: 'Holiday Special',
        description: 'Festive bonus for holiday seasons',
        category: TemplateCategory.SEASONAL,
        bonusType: BonusType.DEPOSIT,
        defaultConfig: {
          percentage: 150,
          minDeposit: 30,
          maxBonus: 300,
          wageringMultiplier: 30,
          validityDays: 14,
        },
        termsTemplate: 'Holiday exclusive. Minimum deposit: ${minDeposit}. Maximum bonus: ${maxBonus}.',
      },
      {
        name: 'Refer a Friend',
        description: 'Bonus for both referrer and referee',
        category: TemplateCategory.PROMOTIONAL,
        bonusType: BonusType.DEPOSIT,
        defaultConfig: {
          amount: 25,
          wageringMultiplier: 10,
          validityDays: 14,
        },
        termsTemplate: 'Referee must deposit minimum $20. Both parties receive $25 bonus.',
      },
    ];

    for (const template of defaultTemplates) {
      await this.templateRepo.save(this.templateRepo.create(template));
    }

    this.logger.log(`Seeded ${defaultTemplates.length} default bonus templates`);
  }

  async findAll(category?: TemplateCategory): Promise<BonusTemplate[]> {
    const where: any = { isActive: true };
    if (category) where.category = category;
    return this.templateRepo.find({ where, order: { category: 'ASC', name: 'ASC' } });
  }

  async findOne(id: string): Promise<BonusTemplate> {
    const template = await this.templateRepo.findOne({ where: { id } });
    if (!template) throw new NotFoundException('Template not found');
    return template;
  }

  async createTemplate(data: Partial<BonusTemplate>): Promise<BonusTemplate> {
    const template = this.templateRepo.create(data);
    return this.templateRepo.save(template);
  }

  async updateTemplate(id: string, updates: Partial<BonusTemplate>): Promise<BonusTemplate> {
    const template = await this.findOne(id);
    Object.assign(template, updates);
    return this.templateRepo.save(template);
  }

  async deleteTemplate(id: string): Promise<boolean> {
    const result = await this.templateRepo.delete(id);
    return (result.affected ?? 0) > 0;
  }

  /**
   * Create a bonus from a template
   */
  async createBonusFromTemplate(
    templateId: string,
    overrides: {
      name?: string;
      description?: string;
      startDate?: Date;
      endDate?: Date;
      bonusCode?: string;
      requiresCode?: boolean;
      isAutoClaim?: boolean;
      status?: BonusStatus;
    } = {},
  ): Promise<Bonus> {
    const template = await this.findOne(templateId);
    const config = template.defaultConfig;

    const bonus = this.bonusRepo.create({
      name: overrides.name || template.name,
      description: overrides.description || template.description,
      type: template.bonusType,
      status: overrides.status || BonusStatus.DRAFT,
      percentage: config.percentage,
      amount: config.amount,
      minDeposit: config.minDeposit,
      maxBonus: config.maxBonus,
      wageringMultiplier: config.wageringMultiplier,
      validityDays: config.validityDays,
      freeSpinsCount: config.freeSpinsCount,
      gameContributions: config.gameContributions,
      startDate: overrides.startDate,
      endDate: overrides.endDate,
      bonusCode: overrides.bonusCode,
      requiresCode: overrides.requiresCode ?? false,
      isAutoClaim: overrides.isAutoClaim ?? false,
    });

    const savedBonus = await this.bonusRepo.save(bonus);

    // Increment usage count
    template.usageCount++;
    await this.templateRepo.save(template);

    this.logger.log(`Created bonus ${savedBonus.id} from template ${template.name}`);

    return savedBonus;
  }
}
