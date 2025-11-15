# BonusEngine Module

Comprehensive bonus and gamification system for NexusGames platform.

## Overview

The BonusEngine module provides:
- **Bonus Management**: Multi-type bonus system with wagering tracking
- **Campaign Management**: Marketing campaigns with A/B testing
- **Gamification**: Achievements, missions, leaderboards, tournaments
- **Loyalty Program**: Tiered loyalty system with points and benefits
- **Notification Engine**: Multi-channel notification delivery

## Architecture

### Entities

#### Bonus System
- `BonusTemplate`: Reusable bonus configurations
- `PlayerBonus`: Player-specific bonus instances
- `WageringProgress`: Wagering requirement tracking

#### Campaign System
- `Campaign`: Marketing campaigns with targeting and A/B testing

#### Gamification System
- `Achievement`: Achievement definitions
- `PlayerAchievement`: Player achievement progress
- `Mission`: Daily/weekly/monthly missions
- `PlayerMission`: Player mission progress
- `Leaderboard`: Competition leaderboards

#### Loyalty System
- `LoyaltyTier`: Tier definitions with benefits
- `PlayerLoyalty`: Player loyalty status and points

#### Notification System
- `Notification`: Multi-channel notifications

### Services

#### BonusService
Core bonus management:
```typescript
// Award bonus
await bonusService.awardBonus(playerId, bonusTemplateId, {
  depositAmount: 100,
  campaignId: 'campaign-123',
});

// Get player bonuses
const bonuses = await bonusService.getPlayerBonuses(playerId);

// Get bonus stats
const stats = await bonusService.getBonusStats(bonusTemplateId);
```

#### WageringService
Wagering tracking and conversion:
```typescript
// Track wagering
await wageringService.trackWagering({
  playerId,
  transactionId,
  gameId,
  category: 'slots',
  betAmount: 10,
});

// Get wagering history
const history = await wageringService.getWageringHistory(playerBonusId);
```

#### CampaignService
Campaign management with A/B testing:
```typescript
// Create campaign
const campaign = await campaignService.createCampaign({
  name: 'Summer Promotion',
  campaignType: CampaignType.BONUS,
  targetAudience: {
    vipTiers: ['GOLD', 'PLATINUM'],
    countries: ['US', 'UK'],
  },
  abTestConfig: {
    enabled: true,
    variants: [
      { id: 'a', weight: 50, bonusTemplateId: 'bonus-1' },
      { id: 'b', weight: 50, bonusTemplateId: 'bonus-2' },
    ],
  },
});

// Assign player to campaign
const result = await campaignService.assignPlayerToCampaign(
  playerId,
  campaignId,
  playerData,
);

// Get analytics
const analytics = await campaignService.getCampaignAnalytics(campaignId);
```

#### GamificationService
Achievements, missions, and leaderboards:
```typescript
// Track achievement progress
await gamificationService.trackAchievementProgress(
  playerId,
  AchievementType.WAGERING_MILESTONE,
  100, // value
);

// Assign missions to player
await gamificationService.assignMissionsToPlayer(playerId, tenantId);

// Update leaderboard
await gamificationService.updateLeaderboardStanding(
  leaderboardId,
  playerId,
  username,
  1000, // score
);
```

#### LoyaltyService
Loyalty program management:
```typescript
// Initialize player loyalty
await loyaltyService.initializePlayerLoyalty(playerId, tenantId);

// Award points
await loyaltyService.awardPoints(playerId, 100, 'wagering');

// Track wagering (auto-awards points)
await loyaltyService.trackWagering(playerId, 1000);

// Get loyalty stats
const stats = await loyaltyService.getLoyaltyStats(playerId);
```

#### NotificationService
Multi-channel notifications:
```typescript
// Send bonus awarded notification
await notificationService.sendBonusAwardedNotification(playerId, bonus);

// Get player notifications
const notifications = await notificationService.getPlayerNotifications(playerId);

// Mark as read
await notificationService.markAsRead(notificationId);
```

## Bonus Types

### 1. Welcome Bonus
First-time deposit bonus for new players.

### 2. Deposit Bonus
Percentage or fixed bonus on deposits.

### 3. No-Deposit Bonus
Free bonus without deposit requirement.

### 4. Free Spins
Free game rounds for specific slots.

### 5. Cashback
Percentage of losses returned.

### 6. Reload Bonus
Bonus for subsequent deposits.

### 7. VIP Rewards
Exclusive bonuses for VIP players.

### 8. Referral Bonus
Rewards for referring new players.

## Features

### Wagering Engine

**Contribution Rates**: Different games contribute differently to wagering:
```typescript
gameContributions: {
  'slots': 100,      // 100% contribution
  'table-games': 20, // 20% contribution
  'live-casino': 10, // 10% contribution
}
```

**Abuse Detection**: Monitors patterns to detect bonus abuse.

**Auto-Conversion**: Automatically converts bonus to real money when wagering complete.

### Campaign Management

**Target Audience Selection**:
- VIP tiers
- Geographic targeting
- Player segments
- Registration date ranges
- Deposit ranges

**A/B Testing**:
- Multiple variants
- Weighted distribution
- Performance tracking
- Auto-optimization

**ROI Tracking**:
- Impressions, clicks, conversions
- Revenue tracking
- Cost per conversion
- Campaign ROI calculation

### Gamification

**Achievement System**:
- Multiple achievement types
- Progress tracking
- Tiered rewards
- Repeatable achievements

**Mission System**:
- Daily, weekly, monthly missions
- Multi-objective missions
- Quest chains
- Timed missions

**Leaderboards**:
- Wagering, wins, points-based
- Prize pools with tier rewards
- Real-time standings
- Tournament support

### Loyalty Program

**Tier System**:
- Multiple tiers (Bronze → Diamond)
- Point-based progression
- Tier-specific benefits

**Benefits**:
- Cashback percentage
- Bonus multipliers
- Point multipliers
- Weekly/monthly bonuses
- Birthday bonuses
- Exclusive offers
- Priority support

**Point Accumulation**:
- Wagering points
- Deposit points
- Achievement points
- Mission completion points

### Notification Engine

**Channels**:
- In-app notifications
- Push notifications
- Email
- SMS

**Notification Types**:
- Bonus awarded
- Bonus expiring
- Wagering progress
- Achievement unlocked
- Level up
- Mission available/completed
- Tournament updates
- Campaign messages

**Features**:
- Template support
- Scheduled delivery
- Priority handling
- Retry mechanism
- Multi-channel delivery

## API Endpoints

### Bonus Endpoints

```
POST   /bonus/templates              Create bonus template
PUT    /bonus/templates/:id          Update bonus template
GET    /bonus/templates/:id          Get bonus template
GET    /bonus/templates              Get active bonuses
POST   /bonus/award                  Award bonus to player
GET    /bonus/player/:playerId       Get player bonuses
GET    /bonus/player/:playerId/active Get active bonus
POST   /bonus/:bonusId/forfeit       Forfeit bonus
GET    /bonus/stats/:bonusTemplateId Get bonus stats
GET    /bonus/wagering/:id/history   Get wagering history
GET    /bonus/wagering/:id/stats     Get wagering stats
```

### Campaign Endpoints

```
POST   /campaign                     Create campaign
PUT    /campaign/:id                 Update campaign
GET    /campaign/:id                 Get campaign
GET    /campaign                     Get active campaigns
POST   /campaign/:id/assign          Assign player
POST   /campaign/:id/track-click     Track click
POST   /campaign/:id/track-conversion Track conversion
GET    /campaign/:id/analytics       Get analytics
POST   /campaign/:id/optimize        Optimize campaign
POST   /campaign/:id/activate        Activate campaign
POST   /campaign/:id/pause           Pause campaign
```

### Gamification Endpoints

```
POST   /gamification/achievements              Create achievement
GET    /gamification/achievements/player/:id   Get player achievements
POST   /gamification/achievements/:id/claim    Claim achievement

POST   /gamification/missions                  Create mission
POST   /gamification/missions/assign/:id       Assign missions
POST   /gamification/missions/:id/claim        Claim mission

POST   /gamification/leaderboards              Create leaderboard
GET    /gamification/leaderboards/:id          Get leaderboard
POST   /gamification/leaderboards/:id/update   Update standing
POST   /gamification/leaderboards/:id/finalize Finalize leaderboard
```

### Loyalty Endpoints

```
POST   /loyalty/tiers                          Create tier
PUT    /loyalty/tiers/:id                      Update tier
GET    /loyalty/tiers                          Get tiers
POST   /loyalty/player/:id/initialize          Initialize player loyalty
GET    /loyalty/player/:id                     Get player loyalty
GET    /loyalty/player/:id/stats               Get loyalty stats
POST   /loyalty/player/:id/points              Award points
POST   /loyalty/player/:id/redeem              Redeem points
POST   /loyalty/player/:id/weekly-bonus        Award weekly bonus
POST   /loyalty/player/:id/birthday-bonus      Award birthday bonus
```

## Database Schema

All entities use PostgreSQL with JSONB for flexible configurations.

Key indexes:
- Player ID + Status for quick bonus lookups
- Tenant ID for multi-tenancy
- Date ranges for campaigns and leaderboards
- Status fields for filtering active items

## Integration Points

### Transaction System
Wagering service listens to transaction events via Kafka to track wagering progress.

### Wallet System
Bonus conversions create wallet transactions to add converted amounts.

### Player System
Loyalty system integrates with player VIP tiers.

### Audit System
All bonus awards, conversions, and point transactions are audited.

## Scheduled Jobs

Recommended cron jobs:

```typescript
// Expire old bonuses daily
@Cron('0 0 * * *')
async expireBonuses() {
  await bonusService.expireBonuses();
}

// Process pending notifications every minute
@Cron('* * * * *')
async processNotifications() {
  await notificationService.processPendingNotifications();
}

// Award weekly bonuses on Mondays
@Cron('0 0 * * 1')
async awardWeeklyBonuses() {
  // Implementation
}

// Optimize campaigns hourly
@Cron('0 * * * *')
async optimizeCampaigns() {
  // Implementation
}
```

## Security Considerations

1. **Bonus Abuse Prevention**:
   - Max usage limits per player
   - IP tracking
   - Pattern detection
   - Manual review flags

2. **Campaign Fraud**:
   - Budget limits
   - Participant limits
   - Eligibility verification

3. **Point Manipulation**:
   - Audit logging
   - Point redemption limits
   - Tier upgrade verification

## Performance Optimization

1. **Caching**:
   - Active bonuses in Redis
   - Loyalty tier configurations
   - Leaderboard standings

2. **Database**:
   - Proper indexing
   - JSONB indexes for common queries
   - Partitioning for large tables

3. **Event-Driven**:
   - Kafka for async processing
   - Wagering tracking via events
   - Notification queue

## Testing

Example test:
```typescript
describe('BonusService', () => {
  it('should award deposit bonus', async () => {
    const bonus = await bonusService.awardBonus(
      'player-1',
      'template-1',
      { depositAmount: 100 }
    );

    expect(bonus.bonusAmount).toBe(100); // 100% bonus
    expect(bonus.wageringRequirement).toBe(3500); // 35x
    expect(bonus.status).toBe(PlayerBonusStatus.ACTIVE);
  });

  it('should track wagering progress', async () => {
    await wageringService.trackWagering({
      playerId: 'player-1',
      transactionId: 'tx-1',
      gameId: 'slot-1',
      category: 'slots',
      betAmount: 10,
    });

    const bonus = await bonusService.getPlayerActiveBonus('player-1');
    expect(bonus.wageredAmount).toBe(10);
    expect(bonus.wageringProgressPercent).toBe(0.29); // 10/3500
  });
});
```

## Future Enhancements

- [ ] Bonus marketplace for players to browse offers
- [ ] Social features for achievements
- [ ] Clan/team leaderboards
- [ ] Advanced A/B testing with ML optimization
- [ ] Predictive bonus recommendations
- [ ] Real-time notification via WebSockets
- [ ] Integration with payment providers for instant bonuses
- [ ] Advanced analytics dashboard
- [ ] Bonus templates marketplace for operators

## Support

For questions or issues, contact the platform team.
