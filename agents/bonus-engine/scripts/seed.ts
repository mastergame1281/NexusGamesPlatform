import { DataSource } from 'typeorm';
import { Bonus, BonusType, BonusStatus } from '../src/modules/bonus/entities/bonus.entity';
import { Achievement, AchievementType, AchievementRarity } from '../src/modules/gamification/entities/achievement.entity';
import { LoyaltyTier } from '../src/modules/loyalty/entities/loyalty-tier.entity';
import { NotificationTemplate, NotificationType, NotificationChannel } from '../src/modules/notification/entities/notification-template.entity';

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'bonus_engine',
  entities: [__dirname + '/../src/**/*.entity{.ts,.js}'],
  synchronize: true,
});

async function seed() {
  await dataSource.initialize();

  const bonusRepo = dataSource.getRepository(Bonus);
  const achievementRepo = dataSource.getRepository(Achievement);
  const tierRepo = dataSource.getRepository(LoyaltyTier);
  const templateRepo = dataSource.getRepository(NotificationTemplate);

  // Seed Bonuses
  const bonuses = [
    {
      name: '100% Welcome Bonus',
      description: 'Get 100% match on your first deposit up to $500',
      type: BonusType.WELCOME,
      status: BonusStatus.ACTIVE,
      percentage: 100,
      maxBonus: 500,
      wageringMultiplier: 30,
      validityDays: 30,
      isAutoClaim: true,
    },
    {
      name: '50 Free Spins',
      description: '50 free spins on Starburst slot',
      type: BonusType.FREE_SPINS,
      status: BonusStatus.ACTIVE,
      freeSpinsCount: 50,
      freeSpinsGame: 'starburst',
      wageringMultiplier: 35,
      validityDays: 7,
      isAutoClaim: false,
      requiresCode: true,
      bonusCode: 'SPIN50',
    },
    {
      name: '$10 No Deposit Bonus',
      description: 'Free $10 to try our casino',
      type: BonusType.NO_DEPOSIT,
      status: BonusStatus.ACTIVE,
      amount: 10,
      wageringMultiplier: 50,
      validityDays: 3,
      isAutoClaim: true,
    },
    {
      name: 'Weekly Reload 25%',
      description: '25% bonus on weekly deposits',
      type: BonusType.RELOAD,
      status: BonusStatus.ACTIVE,
      percentage: 25,
      maxBonus: 100,
      minDeposit: 20,
      wageringMultiplier: 25,
      validityDays: 14,
    },
  ];

  for (const bonus of bonuses) {
    await bonusRepo.save(bonusRepo.create(bonus));
  }

  // Seed Achievements
  const achievements = [
    {
      name: 'First Deposit',
      description: 'Make your first deposit',
      type: AchievementType.FIRST_DEPOSIT,
      rarity: AchievementRarity.COMMON,
      pointsReward: 100,
      criteria: { metric: 'deposits', threshold: 1 },
      isActive: true,
    },
    {
      name: 'High Roller',
      description: 'Wager $10,000 in total',
      type: AchievementType.WAGERING,
      rarity: AchievementRarity.RARE,
      pointsReward: 500,
      criteria: { metric: 'totalWagering', threshold: 10000 },
      isActive: true,
    },
    {
      name: 'Winning Streak',
      description: 'Win 10 games in a row',
      type: AchievementType.STREAK,
      rarity: AchievementRarity.EPIC,
      pointsReward: 1000,
      criteria: { metric: 'winStreak', threshold: 10 },
      isActive: true,
    },
  ];

  for (const achievement of achievements) {
    await achievementRepo.save(achievementRepo.create(achievement));
  }

  // Seed Loyalty Tiers
  const tiers = [
    {
      name: 'Bronze',
      level: 1,
      pointsRequired: 0,
      cashbackRate: 0.5,
      pointsMultiplier: 1.0,
      benefits: {},
      color: '#CD7F32',
    },
    {
      name: 'Silver',
      level: 2,
      pointsRequired: 10000,
      cashbackRate: 1.0,
      pointsMultiplier: 1.2,
      benefits: { monthlyBonus: 10 },
      color: '#C0C0C0',
    },
    {
      name: 'Gold',
      level: 3,
      pointsRequired: 50000,
      cashbackRate: 2.0,
      pointsMultiplier: 1.5,
      benefits: { monthlyBonus: 50, birthdayBonus: 100, fasterWithdrawals: true },
      color: '#FFD700',
    },
    {
      name: 'Platinum',
      level: 4,
      pointsRequired: 200000,
      cashbackRate: 3.0,
      pointsMultiplier: 2.0,
      benefits: {
        monthlyBonus: 200,
        birthdayBonus: 500,
        dedicatedManager: true,
        fasterWithdrawals: true,
        exclusiveEvents: true,
      },
      color: '#E5E4E2',
    },
    {
      name: 'Diamond',
      level: 5,
      pointsRequired: 1000000,
      cashbackRate: 5.0,
      pointsMultiplier: 3.0,
      benefits: {
        monthlyBonus: 1000,
        birthdayBonus: 2000,
        dedicatedManager: true,
        fasterWithdrawals: true,
        exclusiveEvents: true,
        customLimits: true,
      },
      color: '#B9F2FF',
    },
  ];

  for (const tier of tiers) {
    await tierRepo.save(tierRepo.create(tier));
  }

  // Seed Notification Templates
  const templates = [
    {
      name: 'Bonus Claimed Email',
      type: NotificationType.BONUS_CLAIMED,
      channel: NotificationChannel.EMAIL,
      subject: 'Your bonus has been activated!',
      template: 'Congratulations! Your {{bonusAmount}} bonus has been added to your account.',
      variables: ['bonusAmount'],
      isActive: true,
    },
    {
      name: 'Wagering Completed Push',
      type: NotificationType.WAGERING_COMPLETED,
      channel: NotificationChannel.PUSH,
      subject: 'Wagering Complete!',
      template: 'Great news! {{withdrawableAmount}} is now available for withdrawal.',
      variables: ['withdrawableAmount'],
      isActive: true,
    },
    {
      name: 'Achievement Unlocked',
      type: NotificationType.ACHIEVEMENT_UNLOCKED,
      channel: NotificationChannel.IN_APP,
      template: 'Achievement Unlocked: {{achievementName}}! You earned {{pointsAwarded}} points.',
      variables: ['achievementName', 'pointsAwarded'],
      isActive: true,
    },
  ];

  for (const template of templates) {
    await templateRepo.save(templateRepo.create(template));
  }

  console.log('✅ Seed data created successfully');
  await dataSource.destroy();
}

seed().catch((error) => {
  console.error('❌ Seed failed:', error);
  process.exit(1);
});
