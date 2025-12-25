# Bonus Engine API Documentation

## GraphQL Endpoint

`POST http://localhost:8004/graphql`

## Bonus Operations

### Create Bonus

```graphql
mutation CreateBonus($input: CreateBonusDto!) {
  createBonus(input: $input) {
    id
    name
    type
    status
    amount
    percentage
    wageringMultiplier
    validityDays
  }
}
```

Variables:
```json
{
  "input": {
    "name": "Welcome Bonus 100%",
    "description": "Double your first deposit",
    "type": "WELCOME",
    "percentage": 100,
    "maxBonus": 500,
    "wageringMultiplier": 30,
    "validityDays": 30,
    "isAutoClaim": true
  }
}
```

### Get Active Bonuses

```graphql
query GetBonuses {
  bonuses(status: ACTIVE) {
    id
    name
    type
    description
    amount
    percentage
    minDeposit
    maxBonus
    wageringMultiplier
    validityDays
    requiresCode
    bonusCode
  }
}
```

### Claim Bonus

```graphql
mutation ClaimBonus($input: ClaimBonusDto!) {
  claimBonus(input: $input) {
    id
    bonusAmount
    wageringRequired
    wageringCompleted
    bonusBalance
    status
    expiresAt
  }
}
```

Variables:
```json
{
  "input": {
    "bonusId": "uuid",
    "playerId": "uuid",
    "depositAmount": 100,
    "bonusCode": "WELCOME100"
  }
}
```

### Get Player Bonuses

```graphql
query GetPlayerBonuses($playerId: String!) {
  playerBonuses(playerId: $playerId, status: ACTIVE) {
    id
    bonus {
      name
      type
    }
    bonusAmount
    wageringRequired
    wageringCompleted
    bonusBalance
    status
    expiresAt
  }
}
```

### Forfeit Bonus

```graphql
mutation ForfeitBonus($playerBonusId: String!, $playerId: String!) {
  forfeitBonus(playerBonusId: $playerBonusId, playerId: $playerId) {
    id
    status
    bonusBalance
  }
}
```

## Campaign Operations

### Get Campaign Analytics

```graphql
query GetCampaignAnalytics($campaignId: String!) {
  campaignAnalytics(campaignId: $campaignId) {
    campaignId
    name
    status
    totalImpressions
    totalClicks
    totalConversions
    conversionRate
    budget
    spent
    roi
    variants {
      variantId
      name
      impressions
      clicks
      conversions
      ctr
      conversionRate
    }
  }
}
```

## Gamification Operations

### Get Player Achievements

```graphql
query GetPlayerAchievements($playerId: String!) {
  playerAchievements(playerId: $playerId) {
    id
    achievement {
      name
      description
      type
      rarity
      pointsReward
    }
    progress
    isCompleted
    completedAt
  }
}
```

### Get Player Level

```graphql
query GetPlayerLevel($playerId: String!) {
  playerLevel(playerId: $playerId) {
    currentLevel
    totalPoints
    currentLevelPoints
    pointsToNextLevel
    statistics
  }
}
```

### Get Leaderboard

```graphql
query GetLeaderboard($leaderboardId: String!, $limit: Int) {
  leaderboard(leaderboardId: $leaderboardId, limit: $limit) {
    playerId
    playerName
    score
    rank
  }
}
```

## Loyalty Operations

### Get Player Loyalty

```graphql
query GetPlayerLoyalty($playerId: String!) {
  playerLoyalty(playerId: $playerId) {
    tier {
      name
      level
      cashbackRate
      pointsMultiplier
      benefits
    }
    loyaltyPoints
    lifetimePoints
    cashbackEarned
    cashbackRedeemed
  }
}
```

### Get Loyalty Tiers

```graphql
query GetLoyaltyTiers {
  loyaltyTiers {
    id
    name
    level
    pointsRequired
    cashbackRate
    pointsMultiplier
    benefits
    color
  }
}
```

### Redeem Cashback

```graphql
mutation RedeemCashback($playerId: String!) {
  redeemCashback(playerId: $playerId)
}
```

## Wagering Operations

### Get Wagering Progress

```graphql
query GetWageringProgress($playerBonusId: String!) {
  wageringProgress(playerBonusId: $playerBonusId) {
    completed
    required
    remaining
    percentage
  }
}
```

### Get Wagering History

```graphql
query GetWageringHistory($playerBonusId: String!) {
  wageringHistory(playerBonusId: $playerBonusId) {
    id
    gameId
    gameName
    gameCategory
    betAmount
    winAmount
    contributionRate
    wageringContribution
    createdAt
  }
}
```

## Notification Operations

### Get Player Notifications

```graphql
query GetPlayerNotifications($playerId: String!, $limit: Int) {
  playerNotifications(playerId: $playerId, limit: $limit) {
    id
    type
    channel
    subject
    content
    status
    sentAt
    deliveredAt
    openedAt
  }
}
```

## Event Subscriptions

The Bonus Engine emits events via Kafka for real-time updates:

### Topics

- `bonus.events` - Bonus lifecycle events
- `wagering.events` - Wagering progress events
- `gamification.events` - Achievement and level events
- `loyalty.events` - Loyalty tier and cashback events
- `notification.events` - Notification delivery events

### Event Formats

#### bonus.claimed
```json
{
  "eventType": "bonus.claimed",
  "playerId": "uuid",
  "bonusId": "uuid",
  "playerBonusId": "uuid",
  "amount": 100,
  "timestamp": "2025-01-15T10:30:00Z"
}
```

#### wagering.completed
```json
{
  "eventType": "wagering.completed",
  "playerId": "uuid",
  "playerBonusId": "uuid",
  "withdrawableAmount": 100,
  "timestamp": "2025-01-15T10:30:00Z"
}
```

#### achievement.unlocked
```json
{
  "eventType": "achievement.unlocked",
  "playerId": "uuid",
  "achievementId": "uuid",
  "achievementName": "High Roller",
  "pointsAwarded": 500,
  "timestamp": "2025-01-15T10:30:00Z"
}
```

## Error Handling

All errors follow standard GraphQL error format:

```json
{
  "errors": [
    {
      "message": "Bonus not found",
      "extensions": {
        "code": "NOT_FOUND",
        "statusCode": 404
      }
    }
  ]
}
```

### Common Error Codes

- `NOT_FOUND` - Resource not found
- `BAD_REQUEST` - Invalid input
- `FORBIDDEN` - Action not allowed
- `INTERNAL_SERVER_ERROR` - Server error
