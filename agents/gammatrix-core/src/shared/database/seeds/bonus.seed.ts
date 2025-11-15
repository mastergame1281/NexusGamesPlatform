import { DataSource } from 'typeorm';
import { BonusTemplate, BonusType, TriggerType, BonusStatus } from '../../../modules/bonus/entities/bonus-template.entity';
import { LoyaltyTier } from '../../../modules/bonus/entities/loyalty-tier.entity';
import { Achievement, AchievementType, AchievementRarity } from '../../../modules/bonus/entities/achievement.entity';
import { Mission, MissionType, MissionDifficulty } from '../../../modules/bonus/entities/mission.entity';

export async function seedBonusData(dataSource: DataSource) {
  const bonusTemplateRepo = dataSource.getRepository(BonusTemplate);
  const loyaltyTierRepo = dataSource.getRepository(LoyaltyTier);
  const achievementRepo = dataSource.getRepository(Achievement);
  const missionRepo = dataSource.getRepository(Mission);

  // Seed Bonus Templates
  const bonusTemplates = [
    {
      tenantId: 'default',
      name: 'Welcome Bonus 100%',
      description: 'Get 100% match bonus up to $500 on your first deposit',
      bonusType: BonusType.WELCOME,
      code: 'WELCOME100',
      triggerType: TriggerType.CODE,
      status: BonusStatus.ACTIVE,
      valueConfig: {
        type: 'percentage',
        percentage: 100,
        maxAmount: 500,
        minDeposit: 20,
        currency: 'USD',
      },
      wageringConfig: {
        multiplier: 35,
        wagerOnBonus: true,
        wagerOnDeposit: false,
        validityDays: 30,
        maxBetAmount: 5,
      },
      gameRestrictions: {
        gameContributions: {
          'slots': 100,
          'table-games': 20,
          'live-casino': 10,
          'default': 100,
        },
      },
      eligibilityCriteria: {
        newPlayersOnly: true,
        requiresKyc: false,
        maxUsagePerPlayer: 1,
      },
      totalBudget: 50000,
      maxClaims: 1000,
      priority: 100,
      isFeatured: true,
    },
    {
      tenantId: 'default',
      name: 'No Deposit Bonus',
      description: 'Claim your $10 no deposit bonus - no deposit required!',
      bonusType: BonusType.NO_DEPOSIT,
      triggerType: TriggerType.AUTOMATIC,
      status: BonusStatus.ACTIVE,
      valueConfig: {
        type: 'fixed',
        amount: 10,
        currency: 'USD',
      },
      wageringConfig: {
        multiplier: 50,
        wagerOnBonus: true,
        wagerOnDeposit: false,
        validityDays: 7,
        maxBetAmount: 2,
      },
      gameRestrictions: {
        allowedGames: ['slot-1', 'slot-2', 'slot-3'],
        gameContributions: {
          'slots': 100,
          'default': 0,
        },
      },
      eligibilityCriteria: {
        newPlayersOnly: true,
        requiresKyc: true,
        maxUsagePerPlayer: 1,
      },
      totalBudget: 10000,
      maxClaims: 1000,
      priority: 90,
      isFeatured: true,
    },
    {
      tenantId: 'default',
      name: 'Free Spins Friday',
      description: 'Get 50 free spins on selected slots every Friday',
      bonusType: BonusType.FREE_SPINS,
      triggerType: TriggerType.MANUAL,
      status: BonusStatus.ACTIVE,
      valueConfig: {
        type: 'free_spins',
        amount: 50,
        currency: 'USD',
      },
      wageringConfig: {
        multiplier: 40,
        wagerOnBonus: true,
        wagerOnDeposit: false,
        validityDays: 7,
      },
      priority: 50,
      isFeatured: false,
    },
    {
      tenantId: 'default',
      name: '10% Weekly Cashback',
      description: 'Get 10% cashback on your weekly losses',
      bonusType: BonusType.CASHBACK,
      triggerType: TriggerType.AUTOMATIC,
      status: BonusStatus.ACTIVE,
      valueConfig: {
        type: 'percentage',
        percentage: 10,
        maxAmount: 200,
        currency: 'USD',
      },
      wageringConfig: {
        multiplier: 5,
        wagerOnBonus: true,
        wagerOnDeposit: false,
        validityDays: 7,
      },
      priority: 60,
      isFeatured: false,
    },
  ];

  for (const template of bonusTemplates) {
    const existing = await bonusTemplateRepo.findOne({ where: { code: template.code } });
    if (!existing) {
      await bonusTemplateRepo.save(bonusTemplateRepo.create(template as any));
    }
  }

  // Seed Loyalty Tiers
  const loyaltyTiers = [
    {
      tenantId: 'default',
      name: 'Bronze',
      description: 'Entry level tier for all players',
      level: 1,
      pointsRequired: 0,
      color: '#CD7F32',
      benefits: {
        cashbackPercent: 0,
        bonusMultiplier: 1,
        pointsMultiplier: 1,
        weeklyBonus: 0,
        monthlyBonus: 0,
        birthdayBonus: 10,
      },
      displayOrder: 1,
      isActive: true,
    },
    {
      tenantId: 'default',
      name: 'Silver',
      description: 'Unlock exclusive perks and bonuses',
      level: 2,
      pointsRequired: 1000,
      color: '#C0C0C0',
      benefits: {
        cashbackPercent: 3,
        bonusMultiplier: 1.1,
        pointsMultiplier: 1.2,
        weeklyBonus: 5,
        monthlyBonus: 25,
        birthdayBonus: 25,
      },
      displayOrder: 2,
      isActive: true,
    },
    {
      tenantId: 'default',
      name: 'Gold',
      description: 'Premium tier with enhanced benefits',
      level: 3,
      pointsRequired: 5000,
      color: '#FFD700',
      benefits: {
        cashbackPercent: 5,
        bonusMultiplier: 1.25,
        pointsMultiplier: 1.5,
        weeklyBonus: 15,
        monthlyBonus: 75,
        birthdayBonus: 50,
        prioritySupport: true,
      },
      displayOrder: 3,
      isActive: true,
    },
    {
      tenantId: 'default',
      name: 'Platinum',
      description: 'Elite tier with maximum rewards',
      level: 4,
      pointsRequired: 20000,
      color: '#E5E4E2',
      benefits: {
        cashbackPercent: 8,
        bonusMultiplier: 1.5,
        pointsMultiplier: 2,
        weeklyBonus: 30,
        monthlyBonus: 150,
        birthdayBonus: 100,
        prioritySupport: true,
        fasterWithdrawals: true,
      },
      displayOrder: 4,
      isActive: true,
    },
    {
      tenantId: 'default',
      name: 'Diamond',
      description: 'Ultimate VIP status with exclusive privileges',
      level: 5,
      pointsRequired: 50000,
      color: '#B9F2FF',
      benefits: {
        cashbackPercent: 12,
        bonusMultiplier: 2,
        pointsMultiplier: 3,
        weeklyBonus: 50,
        monthlyBonus: 300,
        birthdayBonus: 250,
        prioritySupport: true,
        fasterWithdrawals: true,
        personalAccountManager: true,
        invitesToEvents: true,
      },
      displayOrder: 5,
      isActive: true,
    },
  ];

  for (const tier of loyaltyTiers) {
    const existing = await loyaltyTierRepo.findOne({
      where: { tenantId: tier.tenantId, level: tier.level },
    });
    if (!existing) {
      await loyaltyTierRepo.save(loyaltyTierRepo.create(tier as any));
    }
  }

  // Seed Achievements
  const achievements = [
    {
      tenantId: 'default',
      name: 'First Steps',
      description: 'Complete your first game round',
      achievementType: AchievementType.REGISTRATION,
      rarity: AchievementRarity.COMMON,
      completionCriteria: {
        type: 'count',
        target: 1,
      },
      rewards: {
        points: 10,
      },
      isActive: true,
      isHidden: false,
      isRepeatable: false,
      points: 10,
      displayOrder: 1,
    },
    {
      tenantId: 'default',
      name: 'First Blood',
      description: 'Make your first deposit',
      achievementType: AchievementType.FIRST_DEPOSIT,
      rarity: AchievementRarity.COMMON,
      completionCriteria: {
        type: 'count',
        target: 1,
      },
      rewards: {
        points: 50,
        cashAmount: 5,
      },
      isActive: true,
      isHidden: false,
      isRepeatable: false,
      points: 50,
      displayOrder: 2,
    },
    {
      tenantId: 'default',
      name: 'High Roller',
      description: 'Wager $10,000 in total',
      achievementType: AchievementType.WAGERING_MILESTONE,
      rarity: AchievementRarity.RARE,
      completionCriteria: {
        type: 'amount',
        target: 10000,
      },
      rewards: {
        points: 500,
        cashAmount: 50,
      },
      isActive: true,
      isHidden: false,
      isRepeatable: false,
      points: 500,
      displayOrder: 3,
    },
    {
      tenantId: 'default',
      name: 'Winning Streak',
      description: 'Win 10 rounds in a row',
      achievementType: AchievementType.WIN_STREAK,
      rarity: AchievementRarity.EPIC,
      completionCriteria: {
        type: 'streak',
        target: 10,
      },
      rewards: {
        points: 1000,
        cashAmount: 100,
      },
      isActive: true,
      isHidden: false,
      isRepeatable: true,
      points: 1000,
      displayOrder: 4,
    },
  ];

  for (const achievement of achievements) {
    const existing = await achievementRepo.findOne({
      where: { tenantId: achievement.tenantId, name: achievement.name },
    });
    if (!existing) {
      await achievementRepo.save(achievementRepo.create(achievement as any));
    }
  }

  // Seed Missions
  const missions = [
    {
      tenantId: 'default',
      name: 'Daily Spinner',
      description: 'Play 50 spins on any slot game',
      missionType: MissionType.DAILY,
      difficulty: MissionDifficulty.EASY,
      objectives: [
        {
          id: 'obj-1',
          description: 'Play 50 spins',
          type: 'play_game',
          target: 50,
          category: 'slots',
        },
      ],
      rewards: {
        points: 100,
        freeSpins: 10,
      },
      durationHours: 24,
      isActive: true,
      isRepeatable: true,
      displayOrder: 1,
    },
    {
      tenantId: 'default',
      name: 'Weekly Warrior',
      description: 'Wager $500 this week',
      missionType: MissionType.WEEKLY,
      difficulty: MissionDifficulty.MEDIUM,
      objectives: [
        {
          id: 'obj-1',
          description: 'Wager $500',
          type: 'wager',
          target: 500,
        },
      ],
      rewards: {
        points: 500,
        cashAmount: 25,
      },
      durationHours: 168, // 7 days
      isActive: true,
      isRepeatable: true,
      displayOrder: 2,
    },
    {
      tenantId: 'default',
      name: 'Monthly Master',
      description: 'Play every day this month',
      missionType: MissionType.MONTHLY,
      difficulty: MissionDifficulty.HARD,
      objectives: [
        {
          id: 'obj-1',
          description: 'Login 30 days',
          type: 'play_game',
          target: 30,
        },
      ],
      rewards: {
        points: 2000,
        cashAmount: 100,
      },
      durationHours: 720, // 30 days
      isActive: true,
      isRepeatable: true,
      displayOrder: 3,
    },
  ];

  for (const mission of missions) {
    const existing = await missionRepo.findOne({
      where: { tenantId: mission.tenantId, name: mission.name },
    });
    if (!existing) {
      await missionRepo.save(missionRepo.create(mission as any));
    }
  }

  console.log('✅ Bonus seed data created successfully');
}
