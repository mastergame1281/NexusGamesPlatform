# API Frontend Implementation Guide

Backend-to-Frontend handoff documentation for NexusGamesPlatform APIs.

---

## 1. GET /players - Player List

**Base URL:** `gammatrix-core`
**Purpose:** Fetch paginated player list with filters

### Authentication
| Header | Required | Value |
|--------|----------|-------|
| Authorization | Yes | `Bearer {jwt_token}` |

### Query Parameters
| Param | Type | Default | Description |
|-------|------|---------|-------------|
| page | number | 1 | Page number |
| limit | number | 20 | Items per page |
| status | string | - | Filter: `ACTIVE`, `SUSPENDED`, `SELF_EXCLUDED`, `CLOSED`, `PENDING_VERIFICATION` |
| search | string | - | Search by email/username |
| vipTier | string | - | Filter: `BRONZE`, `SILVER`, `GOLD`, `PLATINUM`, `DIAMOND`, `VIP` |

### Response (200)
```typescript
interface PlayersResponse {
  data: Player[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

interface Player {
  id: string;                    // UUID
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;           // ISO date
  country: string;
  city?: string;
  phone: string;
  phoneVerified: boolean;
  emailVerified: boolean;
  status: 'ACTIVE' | 'SUSPENDED' | 'SELF_EXCLUDED' | 'CLOSED' | 'PENDING_VERIFICATION';
  vipTier: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND' | 'VIP';
  kycVerified: boolean;
  currency: string;
  locale: string;
  timezone: string;
  lastLoginAt?: string;          // ISO datetime
  createdAt: string;             // ISO datetime
}
```

### Error Responses
| Status | When |
|--------|------|
| 401 | Invalid/missing JWT |
| 403 | Insufficient permissions |

### Example
```bash
curl -X GET "/players?page=1&limit=10&status=ACTIVE&vipTier=GOLD" \
  -H "Authorization: Bearer eyJ..."
```

### Frontend Notes
- Debounce search input (300ms)
- Cache results for pagination (stale-while-revalidate)
- Status badge colors: ACTIVE=green, SUSPENDED=red, PENDING_VERIFICATION=yellow

---

## 2. GET /games - Game Catalog Search

**Base URL:** `game-catalog`
**Purpose:** Search and filter game catalog

### Query Parameters
```typescript
interface GameSearchParams {
  query?: string;           // Text search
  type?: string;            // Game type filter
  providerId?: string;      // Provider UUID
  categoryId?: string;      // Category UUID
  volatility?: string;      // LOW, MEDIUM, HIGH
  minRtp?: number;          // Min RTP (0-100)
  maxRtp?: number;          // Max RTP (0-100)
  isMobile?: boolean;       // Mobile-compatible
  isNew?: boolean;          // New games only
  isFeatured?: boolean;     // Featured games only
  page?: number;            // Default: 1
  limit?: number;           // Default: 20, Max: 100
  sort?: string;            // Default: 'popularity_score'
  order?: 'asc' | 'desc';   // Default: 'desc'
}
```

### Response (200)
```typescript
interface GamesResponse {
  data: Game[];
  meta: {
    total: number;
    page: number;
    limit: number;
  };
}

interface Game {
  id: string;
  slug: string;
  name: string;
  description?: string;
  providerId: string;
  providerName: string;
  categoryId: string;
  categoryName: string;
  type: string;
  rtp: number;
  volatility: 'LOW' | 'MEDIUM' | 'HIGH';
  thumbnail: string;
  bannerImage?: string;
  isMobile: boolean;
  isNew: boolean;
  isFeatured: boolean;
  popularityScore: number;
  tags: string[];
  createdAt: string;
}
```

### Related Endpoints
| Endpoint | Description |
|----------|-------------|
| `GET /games/featured?limit=10` | Featured games |
| `GET /games/new?limit=10` | New releases |
| `GET /games/popular?limit=10` | Popular games |
| `GET /games/provider/{providerId}?limit=20` | By provider |
| `GET /games/category/{categoryId}?limit=20` | By category |
| `GET /games/{id}` | Single game by ID |
| `GET /games/slug/{slug}` | Single game by slug |

### Example
```bash
curl -X GET "/games?query=slots&providerId=abc&isMobile=true&limit=20"
```

### Frontend Notes
- Implement infinite scroll or pagination
- Lazy load thumbnails
- Show RTP as percentage (e.g., "96.5%")
- Volatility badges: LOW=green, MEDIUM=yellow, HIGH=red

---

## 3. POST /games/{id}/launch - Launch Game Session

**Base URL:** `game-catalog`
**Purpose:** Initialize game session and get launch URL

### Authentication
| Header | Required | Value |
|--------|----------|-------|
| Authorization | Yes | `Bearer {jwt_token}` |
| x-player-id | Yes | Player UUID |

### Path Parameters
| Param | Type | Description |
|-------|------|-------------|
| id | string | Game UUID |

### Request Body
```typescript
interface LaunchGameRequest {
  mode?: 'real' | 'demo';  // Default: 'real'
}
```

### Response (200)
```typescript
interface LaunchGameResponse {
  gameUrl: string;    // Full URL to launch game
  sessionId: string;  // Session UUID for tracking
}
```

### Error Responses
| Status | Code | When |
|--------|------|------|
| 400 | BAD_REQUEST | Missing x-player-id header |
| 401 | UNAUTHORIZED | Invalid JWT |
| 404 | NOT_FOUND | Game not found |
| 500 | INTERNAL_SERVER_ERROR | Aggregator unavailable |

### Example
```bash
curl -X POST "/games/abc-123/launch" \
  -H "Authorization: Bearer eyJ..." \
  -H "x-player-id: player-uuid-456" \
  -H "Content-Type: application/json" \
  -d '{"mode": "real"}'
```

### Frontend Implementation
```typescript
// React hook example
const useLaunchGame = () => {
  const launchGame = async (gameId: string, mode: 'real' | 'demo' = 'real') => {
    const response = await fetch(`/games/${gameId}/launch`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${getToken()}`,
        'x-player-id': getPlayerId(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mode }),
    });

    if (!response.ok) throw new Error('Failed to launch game');

    const { gameUrl, sessionId } = await response.json();

    // Open in iframe or new window
    window.open(gameUrl, '_blank');

    return sessionId;
  };

  return { launchGame };
};
```

### Frontend Notes
- Show loading spinner during launch (100-500ms typical)
- Handle popup blockers - use iframe fallback
- Demo mode doesn't require player balance
- Platform auto-detected from User-Agent (MOBILE/WEB)

---

## 4. POST /wallets/{id}/reserve - Reserve Funds

**Base URL:** `gammatrix-core`
**Purpose:** Reserve funds for pending operations (bets, withdrawals)

### Authentication
| Header | Required | Value |
|--------|----------|-------|
| Authorization | Yes | `Bearer {jwt_token}` |

### Path Parameters
| Param | Type | Description |
|-------|------|-------------|
| id | string | Wallet UUID |

### Request Body
```typescript
interface ReserveFundsRequest {
  amount: number;  // Amount to reserve (positive decimal)
}
```

### Response (200)
```typescript
interface WalletResponse {
  id: string;
  playerId: string;
  currency: string;
  balance: number;
  reservedBalance: number;
  availableBalance: number;  // balance - reservedBalance
  updatedAt: string;
}
```

### Related Endpoints
| Endpoint | Method | Description |
|----------|--------|-------------|
| `GET /wallets/player/{playerId}` | GET | Get all player wallets |
| `GET /wallets/{id}` | GET | Get wallet details |
| `GET /wallets/{id}/balance` | GET | Get balance only |
| `POST /wallets/{id}/release` | POST | Release reserved funds |

### Error Responses
| Status | When |
|--------|------|
| 400 | Invalid amount (negative, zero, exceeds available) |
| 401 | Invalid JWT |
| 404 | Wallet not found |
| 422 | Insufficient funds |

### Example
```bash
curl -X POST "/wallets/wallet-uuid/reserve" \
  -H "Authorization: Bearer eyJ..." \
  -H "Content-Type: application/json" \
  -d '{"amount": 50.00}'
```

### Frontend Notes
- Always check `availableBalance` before showing bet options
- Optimistic UI update, rollback on error
- Format currency per player locale

---

## 5. GraphQL - Bonus Management

**Base URL:** `bonus-engine/graphql`
**Purpose:** Manage bonuses and player bonus claims

### Enums
```typescript
enum BonusType {
  WELCOME = 'WELCOME',
  DEPOSIT = 'DEPOSIT',
  NO_DEPOSIT = 'NO_DEPOSIT',
  FREE_SPINS = 'FREE_SPINS',
  FREE_BETS = 'FREE_BETS',
  CASHBACK = 'CASHBACK',
  RELOAD = 'RELOAD',
  VIP = 'VIP',
  REFERRAL = 'REFERRAL',
  LOYALTY = 'LOYALTY',
}

enum BonusStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  EXPIRED = 'EXPIRED',
  DRAFT = 'DRAFT',
}

enum PlayerBonusStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  WAGERING = 'WAGERING',
  COMPLETED = 'COMPLETED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
  FORFEITED = 'FORFEITED',
}
```

### Queries

#### Get All Bonuses
```graphql
query GetBonuses($filters: BonusFiltersInput) {
  bonuses(filters: $filters) {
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
    startDate
    endDate
  }
}
```

#### Get Player Bonuses
```graphql
query GetPlayerBonuses($filters: PlayerBonusFiltersInput!) {
  playerBonuses(filters: $filters) {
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
    bonus {
      name
      type
      wageringMultiplier
    }
  }
}

# Variables
{
  "filters": {
    "playerId": "player-uuid",
    "status": "ACTIVE"  # Optional
  }
}
```

### Mutations

#### Claim Bonus
```graphql
mutation ClaimBonus($input: ClaimBonusDto!) {
  claimBonus(input: $input) {
    id
    status
    bonusAmount
    wageringRequired
    expiresAt
  }
}

# Variables
{
  "input": {
    "bonusId": "bonus-uuid",
    "playerId": "player-uuid",
    "bonusCode": "WELCOME100",    # Optional
    "depositAmount": 100          # Optional, for deposit bonuses
  }
}
```

#### Forfeit Bonus
```graphql
mutation ForfeitBonus($playerBonusId: String!, $playerId: String!) {
  forfeitBonus(playerBonusId: $playerBonusId, playerId: $playerId) {
    id
    status
  }
}
```

#### Create Bonus (Admin)
```graphql
mutation CreateBonus($input: CreateBonusDto!) {
  createBonus(input: $input) {
    id
    name
    status
  }
}

# Variables
{
  "input": {
    "name": "Welcome Bonus 100%",
    "type": "WELCOME",
    "percentage": 100,
    "maxBonus": 500,
    "minDeposit": 20,
    "wageringMultiplier": 35,
    "validityDays": 30,
    "isAutoClaim": false,
    "requiresCode": true,
    "bonusCode": "WELCOME100"
  }
}
```

### Types Reference

```typescript
interface Bonus {
  id: string;
  name: string;
  description?: string;
  type: BonusType;
  status: BonusStatus;
  amount?: number;              // Fixed amount
  percentage?: number;          // Match percentage (0-100)
  minDeposit?: number;
  maxBonus?: number;
  wageringMultiplier: number;   // e.g., 35 = 35x
  validityDays: number;
  freeSpinsCount?: number;
  freeSpinsGame?: string;       // Game ID for free spins
  freeBetAmount?: number;
  eligibilityCriteria?: object;
  gameContributions?: Record<string, number>;  // { "slots": 100, "table": 10 }
  termsAndConditions?: object;
  priority: number;
  isAutoClaim: boolean;
  requiresCode: boolean;
  bonusCode?: string;
  startDate?: string;
  endDate?: string;
  createdAt: string;
  updatedAt: string;
}

interface PlayerBonus {
  id: string;
  playerId: string;
  bonusId: string;
  bonus: Bonus;
  status: PlayerBonusStatus;
  bonusAmount: number;
  wageringRequired: number;
  wageringCompleted: number;
  bonusBalance: number;
  withdrawableAmount: number;
  freeSpinsRemaining?: number;
  activatedAt?: string;
  expiresAt?: string;
  completedAt?: string;
  metadata?: object;
  createdAt: string;
  updatedAt: string;
}
```

### Frontend Implementation
```typescript
// Apollo Client example
const CLAIM_BONUS = gql`
  mutation ClaimBonus($input: ClaimBonusDto!) {
    claimBonus(input: $input) {
      id
      status
      bonusAmount
      wageringRequired
      expiresAt
    }
  }
`;

const BonusCard = ({ bonus, playerId }) => {
  const [claimBonus, { loading }] = useMutation(CLAIM_BONUS);

  const handleClaim = async (code?: string) => {
    await claimBonus({
      variables: {
        input: {
          bonusId: bonus.id,
          playerId,
          bonusCode: code,
        },
      },
    });
  };

  return (
    <Card>
      <h3>{bonus.name}</h3>
      <p>{bonus.percentage}% up to ${bonus.maxBonus}</p>
      <p>Wagering: {bonus.wageringMultiplier}x</p>
      <Button onClick={() => handleClaim()} disabled={loading}>
        {bonus.requiresCode ? 'Enter Code' : 'Claim Now'}
      </Button>
    </Card>
  );
};
```

### Frontend Notes
- Show wagering progress as progress bar: `(wageringCompleted / wageringRequired) * 100`
- Display countdown timer for `expiresAt`
- Gray out expired/forfeited bonuses
- Show game contributions in tooltip (slots 100%, table 10%, etc.)

---

## Error Response Standard

All REST endpoints return errors in this format:
```typescript
interface ErrorResponse {
  statusCode: number;
  message: string;
  error?: string;
  details?: Record<string, string[]>;  // Field validation errors
}
```

GraphQL errors follow Apollo error format:
```typescript
interface GraphQLError {
  message: string;
  extensions: {
    code: string;
    exception?: object;
  };
}
```
