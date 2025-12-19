# GraphQL Playground Access Guide

## Accessing the GraphQL Playground

The Bonus Engine GraphQL API includes an interactive playground for testing queries and mutations.

### Local Development (Minikube)

1. **Start the Minikube tunnel** (if not already running):
   ```bash
   minikube service bonus-engine -n applications --url
   ```
   This will output a URL like: `http://127.0.0.1:XXXXX`

2. **Open GraphQL Playground** in your browser:
   Navigate to: `http://127.0.0.1:XXXXX/graphql`

   Replace `XXXXX` with the port number from step 1.

3. **Alternative: Direct NodePort access**:
   The service is exposed on NodePort 30004:
   ```bash
   minikube ip
   ```
   Then navigate to: `http://<minikube-ip>:30004/graphql`

### Production/Cluster Access

Access the playground through the Kong Gateway:
```
http://<gateway-url>/bonus-engine/graphql
```

## Sample Queries

### 1. List All Active Bonuses

```graphql
query GetAllBonuses {
  bonuses {
    id
    name
    type
    status
    amount
    percentage
    minDeposit
    maxBonus
    wageringMultiplier
    validityDays
    priority
    requiresCode
    bonusCode
  }
}
```

### 2. Filter Bonuses by Type

```graphql
query GetWelcomeBonuses {
  bonuses(filters: { type: "WELCOME" }) {
    id
    name
    description
    amount
    percentage
    minDeposit
    maxBonus
    wageringMultiplier
  }
}
```

### 3. Filter Bonuses by Status

```graphql
query GetActiveBonuses {
  bonuses(filters: { status: "ACTIVE" }) {
    id
    name
    type
    priority
  }
}
```

### 4. Get Single Bonus Details

```graphql
query GetBonusDetails {
  bonus(id: "249f4b18-25cd-4c2e-bc6a-031f05188d26") {
    id
    name
    description
    type
    status
    amount
    percentage
    minDeposit
    maxBonus
    wageringMultiplier
    validityDays
    freeSpinsCount
    freeSpinsGame
    isAutoClaim
    requiresCode
    bonusCode
    priority
    createdAt
    updatedAt
  }
}
```

### 5. Get Player Bonuses

```graphql
query GetPlayerBonuses {
  playerBonuses(filters: { playerId: "player-001" }) {
    id
    playerId
    bonusId
    status
    bonusAmount
    wageringRequired
    wageringCompleted
    bonusBalance
    withdrawableAmount
    freeSpinsRemaining
    activatedAt
    expiresAt
    createdAt
  }
}
```

### 6. Get Player Active Bonuses

```graphql
query GetPlayerActiveBonuses {
  playerBonuses(filters: {
    playerId: "player-003"
    status: "ACTIVE"
  }) {
    id
    bonusId
    status
    bonusAmount
    freeSpinsRemaining
    wageringRequired
    wageringCompleted
    bonusBalance
    expiresAt
  }
}
```

### 7. Get Free Spins Bonuses

```graphql
query GetFreeSpinsBonuses {
  bonuses(filters: { type: "FREE_SPINS" }) {
    id
    name
    freeSpinsCount
    freeSpinsGame
    validityDays
    bonusCode
    requiresCode
  }
}
```

## Sample Mutations

### 1. Create a New Bonus

```graphql
mutation CreateWelcomeBonus {
  createBonus(input: {
    name: "Welcome Bonus"
    description: "100% match bonus up to $500 on your first deposit"
    type: WELCOME
    percentage: 100
    minDeposit: 20
    maxBonus: 500
    wageringMultiplier: 35
    validityDays: 30
    isAutoClaim: true
    requiresCode: false
    priority: 10
  }) {
    id
    name
    type
    status
    percentage
    minDeposit
    maxBonus
    wageringMultiplier
    validityDays
  }
}
```

### 2. Create No Deposit Bonus

```graphql
mutation CreateNoDepositBonus {
  createBonus(input: {
    name: "No Deposit Bonus"
    description: "Get $10 free just for signing up"
    type: NO_DEPOSIT
    amount: 10
    wageringMultiplier: 50
    validityDays: 7
    isAutoClaim: true
    requiresCode: false
    priority: 20
  }) {
    id
    name
    amount
    wageringMultiplier
  }
}
```

### 3. Create Free Spins Bonus

```graphql
mutation CreateFreeSpinsBonus {
  createBonus(input: {
    name: "Free Spins Friday"
    description: "50 free spins on Starburst every Friday"
    type: FREE_SPINS
    freeSpinsCount: 50
    freeSpinsGame: "Starburst"
    wageringMultiplier: 40
    validityDays: 1
    isAutoClaim: false
    requiresCode: true
    bonusCode: "FRIDAY50"
    priority: 15
  }) {
    id
    name
    freeSpinsCount
    freeSpinsGame
    bonusCode
  }
}
```

### 4. Claim a Bonus (with deposit)

```graphql
mutation ClaimWelcomeBonus {
  claimBonus(input: {
    bonusId: "249f4b18-25cd-4c2e-bc6a-031f05188d26"
    playerId: "player-001"
    depositAmount: 100
  }) {
    id
    playerId
    bonusId
    status
    bonusAmount
    wageringRequired
    wageringCompleted
    bonusBalance
    expiresAt
    activatedAt
  }
}
```

### 5. Claim Bonus with Code

```graphql
mutation ClaimFreeSpins {
  claimBonus(input: {
    bonusId: "5441e567-4b25-47e3-b38d-0187b89ae344"
    playerId: "player-003"
    bonusCode: "FRIDAY50"
  }) {
    id
    playerId
    bonusId
    status
    bonusAmount
    freeSpinsRemaining
    wageringRequired
    expiresAt
  }
}
```

### 6. Forfeit a Player Bonus

```graphql
mutation ForfeitPlayerBonus {
  forfeitBonus(
    playerBonusId: "ae086c3e-ff91-49ca-a221-a980f6c371bd"
    playerId: "player-004"
  ) {
    id
    playerId
    status
    bonusBalance
  }
}
```

## Available Bonus Types

- `WELCOME` - Welcome bonus for new players
- `DEPOSIT` - Deposit match bonus
- `NO_DEPOSIT` - No deposit required bonus
- `FREE_SPINS` - Free spins on specific games
- `FREE_BETS` - Free betting credits
- `CASHBACK` - Cashback on losses
- `RELOAD` - Reload bonus for existing players
- `VIP` - VIP exclusive bonuses
- `REFERRAL` - Refer-a-friend bonuses
- `LOYALTY` - Loyalty rewards bonus

## Available Bonus Statuses

- `DRAFT` - Bonus created but not yet active
- `ACTIVE` - Bonus is active and can be claimed
- `INACTIVE` - Bonus is inactive
- `EXPIRED` - Bonus has expired

## Available Player Bonus Statuses

- `PENDING` - Bonus claimed but not yet activated
- `ACTIVE` - Bonus is active
- `WAGERING` - Player is currently wagering the bonus
- `COMPLETED` - Wagering requirements completed
- `EXPIRED` - Bonus has expired
- `CANCELLED` - Bonus was cancelled
- `FORFEITED` - Player forfeited the bonus

## Schema Introspection

To explore the full schema, use the **Docs** tab in the GraphQL Playground interface, or run:

```graphql
query IntrospectionQuery {
  __schema {
    types {
      name
      description
    }
  }
}
```

## Tips

1. **Use Variables**: For complex mutations, use the Query Variables panel:
   ```json
   {
     "bonusId": "249f4b18-25cd-4c2e-bc6a-031f05188d26",
     "playerId": "player-001",
     "depositAmount": 100
   }
   ```

2. **Auto-complete**: Press `Ctrl+Space` to see available fields and types

3. **Documentation**: Click on field names to see their documentation

4. **History**: Your query history is saved in the playground

5. **Multiple Tabs**: Open multiple tabs to work with different queries simultaneously

## Current Test Data

The system currently has the following test bonuses:

1. **Welcome Bonus** (ID: `249f4b18-25cd-4c2e-bc6a-031f05188d26`)
   - Type: WELCOME
   - 100% match up to $500
   - Min deposit: $20
   - Wagering: 35x

2. **No Deposit Bonus** (ID: `547a37d2-de0f-48f3-b8eb-d00082583d19`)
   - Type: NO_DEPOSIT
   - $10 free
   - Wagering: 50x

3. **Free Spins Friday** (ID: `5441e567-4b25-47e3-b38d-0187b89ae344`)
   - Type: FREE_SPINS
   - 50 spins on Starburst
   - Code: FRIDAY50
   - Wagering: 40x

4. **Weekly Cashback** (ID: `08230000-7f4d-4810-ad2b-9ae7b543294e`)
   - Type: CASHBACK
   - 10% cashback
   - Wagering: 1x

5. **Reload Bonus** (ID: `122ef13c-b39c-4159-b36a-930a90449545`)
   - Type: RELOAD
   - 50% match up to $250
   - Min deposit: $50
   - Code: RELOAD50
   - Wagering: 30x

6. **VIP High Roller** (ID: `60f09f5c-2ca3-4b98-9bae-8f424d3dc80c`)
   - Type: VIP
   - $2000 fixed bonus
   - Min deposit: $500
   - Wagering: 25x

7. **Refer a Friend** (ID: `71603d56-44a7-464f-9bda-0693973be682`)
   - Type: REFERRAL
   - $50 bonus
   - Wagering: 20x

8. **Loyalty Points Bonus** (ID: `9f4cc334-bd07-443b-b787-a7b69380f2b0`)
   - Type: LOYALTY
   - $25 bonus
   - Wagering: 15x

## Test Players

Test data includes the following players with claimed bonuses:

- `player-001`: Has Welcome Bonus and Reload Bonus
- `player-002`: Has No Deposit Bonus
- `player-003`: Has Free Spins and Loyalty Bonus
- `player-004`: Had Cashback (forfeited)
- `player-005`: Has Referral Bonus
- `player-vip-001`: Has VIP High Roller Bonus
