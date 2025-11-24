# Game Catalog & Launch - Frontend Implementation Guide

Complete API documentation for game browsing, search, recommendations, and game launching.

---

## Architecture Overview

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Frontend      │────▶│  game-catalog   │────▶│   aggregator-   │
│   (Player UI)   │     │   :3006         │     │   integration   │
└─────────────────┘     └─────────────────┘     │   :3007         │
                                                └────────┬────────┘
                                                         │
                                                         ▼
                                                ┌─────────────────┐
                                                │  GSC Aggregator │
                                                │  (Game Provider)│
                                                └─────────────────┘
```

**Services:**
- `game-catalog` - Game search, browse, recommendations
- `aggregator-integration` - Game launching, free rounds, wagering

---

## TypeScript Interfaces

```typescript
// ============ ENUMS ============
type GameStatus = 'active' | 'inactive' | 'maintenance';
type Volatility = 'LOW' | 'MEDIUM' | 'HIGH';
type Platform = 'WEB' | 'MOBILE';
type ProviderStatus = 'active' | 'inactive';
type ProviderHealth = 'healthy' | 'degraded' | 'unhealthy';

// ============ ENTITIES ============
interface Game {
  id: string;                    // UUID
  providerId: string;            // Provider UUID
  provider?: Provider;           // Populated on detail view
  externalId: string;            // Provider's game ID
  name: string;
  slug: string;                  // URL-friendly: "book-of-dead"
  description?: string;
  type: string;                  // "slots", "table", "live", etc.
  volatility?: Volatility;
  rtp?: number;                  // 96.50 = 96.50%
  maxWin?: number;               // Max win multiplier (e.g., 5000x)
  minBet?: number;               // Minimum bet amount
  maxBet?: number;               // Maximum bet amount
  lines?: number;                // Paylines
  reels?: number;                // Number of reels
  features: string[];            // ["free-spins", "wilds", "bonus-buy"]
  theme: string[];               // ["egyptian", "adventure"]
  status: GameStatus;
  isMobile: boolean;
  isDemo: boolean;               // Demo mode available
  isFeatured: boolean;
  isNew: boolean;
  launchDate?: string;           // ISO date
  popularityScore: number;       // Higher = more popular
  metadata: Record<string, any>;
  categories?: Category[];
  createdAt: string;
  updatedAt: string;
}

interface Provider {
  id: string;
  name: string;                  // "NetEnt", "Pragmatic Play"
  code: string;                  // "netent", "pragmatic"
  status: ProviderStatus;
  integrationType: string;       // "seamless", "transfer"
  healthStatus: ProviderHealth;
  lastHealthCheck?: string;
}

interface Category {
  id: string;
  name: string;                  // "Slots", "Table Games"
  slug: string;                  // "slots", "table-games"
  parentId?: string;             // For subcategories
  parent?: Category;
  icon?: string;                 // Icon URL or class
  sortOrder: number;
}

// ============ RESPONSES ============
interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
}
```

---

## 1. Game Catalog Endpoints

### 1.1 Search Games

**GET** `/games`

```typescript
interface GameSearchParams {
  query?: string;           // Text search (name, description)
  type?: string;            // "slots" | "table" | "live" | "crash"
  providerId?: string;      // Filter by provider UUID
  categoryId?: string;      // Filter by category UUID
  volatility?: Volatility;  // "LOW" | "MEDIUM" | "HIGH"
  minRtp?: number;          // Minimum RTP (e.g., 95)
  maxRtp?: number;          // Maximum RTP (e.g., 99)
  isMobile?: boolean;       // Mobile-compatible only
  isNew?: boolean;          // New releases only
  isFeatured?: boolean;     // Featured only
  page?: number;            // Default: 1
  limit?: number;           // Default: 20, Max: 100
  sort?: string;            // Field to sort by
  order?: 'asc' | 'desc';   // Default: 'desc'
}

// Sort options
type SortField =
  | 'popularity_score'  // Default - most popular
  | 'created_at'        // Newest first
  | 'name'              // Alphabetical
  | 'rtp'               // Highest RTP
  | 'launch_date';      // Recent releases
```

**Response:** `PaginatedResponse<Game>`

**Example:**
```typescript
// Fetch popular slots with 95%+ RTP
const params = new URLSearchParams({
  type: 'slots',
  minRtp: '95',
  sort: 'popularity_score',
  order: 'desc',
  limit: '20'
});

const response = await fetch(`/games?${params}`);
const { data, meta } = await response.json();
```

---

### 1.2 Quick Access Endpoints

| Endpoint | Description | Default Limit |
|----------|-------------|---------------|
| `GET /games/featured?limit=10` | Featured/promoted games | 10 |
| `GET /games/new?limit=10` | Recently added games | 10 |
| `GET /games/popular?limit=10` | Most played games | 10 |
| `GET /games/provider/{providerId}?limit=20` | Games by provider | 20 |
| `GET /games/category/{categoryId}?limit=20` | Games by category | 20 |

**Response:** `Game[]`

---

### 1.3 Single Game

**GET** `/games/{id}` - By UUID
**GET** `/games/slug/{slug}` - By slug (SEO-friendly)

**Response:** `Game` (with provider and categories populated)

```typescript
// Fetch by slug for SEO-friendly URLs
const game = await fetch('/games/slug/book-of-dead').then(r => r.json());

// Use in page: /games/book-of-dead
```

---

## 2. Recommendations

### 2.1 Personalized Recommendations

**GET** `/recommendations/player/{playerId}?limit=10`

Returns games based on player's play history, preferences, and similar player behavior.

```typescript
interface RecommendedGame extends Game {
  recommendationReason?: string;  // "Based on your slots history"
  score?: number;                 // Recommendation score
}
```

---

### 2.2 Similar Games

**GET** `/recommendations/similar/{gameId}?limit=5`

Find games similar to a specific game (same provider, theme, features).

```typescript
// On game detail page, show "You might also like"
const similar = await fetch(`/recommendations/similar/${game.id}?limit=5`);
```

---

### 2.3 Trending Games

**GET** `/recommendations/trending?limit=10`

Games with increasing popularity over the last 24-48 hours.

---

## 3. Game Launch

### 3.1 Launch via Game Catalog (Recommended)

**POST** `/games/{id}/launch`

The `game-catalog` service proxies to `aggregator-integration` and handles:
- Platform detection
- Language detection
- IP extraction
- Popularity tracking

**Headers:**
| Header | Required | Description |
|--------|----------|-------------|
| Authorization | Yes | `Bearer {jwt_token}` |
| x-player-id | Yes | Player UUID |

**Request:**
```typescript
interface LaunchRequest {
  mode?: 'real' | 'demo';  // Default: 'real'
}
```

**Response:**
```typescript
interface LaunchResponse {
  gameUrl: string;    // Full URL to open game
  sessionId: string;  // Session tracking ID
}
```

---

### 3.2 Direct Launch (Internal)

**POST** `aggregator-integration/v1/api/launch/game`

Used internally by game-catalog. Direct access for admin/testing.

**Request:**
```typescript
interface DirectLaunchRequest {
  playerId: string;          // Required
  gameId: string;            // Required
  language?: string;         // "en", "de", "ja"
  platform?: Platform;       // "WEB" | "MOBILE"
  playerIp: string;          // Required for geo/regulation
  returnUrl?: string;        // Lobby URL after exit
  currency?: string;         // Player's currency
}
```

**Response:**
```typescript
interface DirectLaunchResponse {
  success: boolean;
  data: {
    url: string;
    sessionId: string;
  };
}
```

---

### 3.3 Launch Super Lobby

**POST** `aggregator-integration/v1/api/launch/super-lobby`

Opens provider's full game lobby instead of single game.

```typescript
interface SuperLobbyRequest {
  playerId: string;
  language?: string;
  platform?: Platform;
  playerIp: string;
  returnUrl?: string;
}
```

---

### 3.4 Game History

**GET** `aggregator-integration/v1/api/launch/history/{wagerCode}`

Get replay URL for a specific game round.

```typescript
interface HistoryResponse {
  success: boolean;
  data: {
    url: string;  // Round replay URL
  };
}
```

---

## 4. Free Rounds (Bonus Spins)

### 4.1 Create Free Round

**POST** `aggregator-integration/v1/api/launch/freeround`

```typescript
interface CreateFreeRoundRequest {
  playerId: string;
  bonusId: string;           // Reference to bonus system
  gameIds: string[];         // Games where free rounds apply
  rounds: number;            // Number of free spins
  betValues: BetValue[];     // Bet configuration
  currency?: string;
}

interface BetValue {
  coinValue: number;         // e.g., 0.01
  betLevel: number;          // e.g., 1
}
```

**Response:**
```typescript
interface FreeRoundResponse {
  success: boolean;
  data: {
    bonusCode: string;       // GSC bonus reference
  };
}
```

---

### 4.2 Get Player Free Rounds

**GET** `aggregator-integration/v1/api/launch/freeround/player/{playerId}`

**Query Params:**
| Param | Required | Description |
|-------|----------|-------------|
| currency | Yes | Player currency code |
| productCode | Yes | GSC product code |
| gameType | Yes | Game type filter |
| channelCode | No | Channel identifier |

---

### 4.3 Cancel Free Round

**POST** `aggregator-integration/v1/api/launch/freeround/cancel`

```typescript
interface CancelFreeRoundRequest {
  playerId: string;
  bonusId: string;
}
```

---

### 4.4 Get Bet Scales

**GET** `aggregator-integration/v1/api/launch/betscales`

Get available bet configurations for games (needed for free round setup).

**Query Params:**
| Param | Required | Description |
|-------|----------|-------------|
| gameIds | Yes | Comma-separated game IDs |
| currency | Yes | Currency code |
| productCode | Yes | GSC product code |
| gameType | Yes | Game type |

---

## 5. Wagering Data

### 5.1 Get Wagering Summary

**GET** `aggregator-integration/v1/api/launch/wagering/{playerId}`

**Query Params:**
| Param | Required | Description |
|-------|----------|-------------|
| startDate | No | ISO date (default: 30 days ago) |
| endDate | No | ISO date (default: now) |

**Response:**
```typescript
interface WageringSummary {
  success: boolean;
  data: {
    playerId: string;
    totalBets: number;
    totalWins: number;
    totalWagered: number;
    netResult: number;
    roundsPlayed: number;
    period: {
      start: string;
      end: string;
    };
  };
}
```

---

## 6. Frontend Implementation

### 6.1 Game Grid Component

```typescript
// hooks/useGames.ts
import { useQuery } from '@tanstack/react-query';

interface UseGamesOptions {
  type?: string;
  providerId?: string;
  categoryId?: string;
  featured?: boolean;
  limit?: number;
}

export const useGames = (options: UseGamesOptions = {}) => {
  const params = new URLSearchParams();

  if (options.type) params.set('type', options.type);
  if (options.providerId) params.set('providerId', options.providerId);
  if (options.categoryId) params.set('categoryId', options.categoryId);
  if (options.featured) params.set('isFeatured', 'true');
  if (options.limit) params.set('limit', String(options.limit));

  return useQuery({
    queryKey: ['games', options],
    queryFn: () => fetch(`/api/games?${params}`).then(r => r.json()),
    staleTime: 60_000, // 1 minute
  });
};

// Featured games
export const useFeaturedGames = (limit = 10) =>
  useQuery({
    queryKey: ['games', 'featured', limit],
    queryFn: () => fetch(`/api/games/featured?limit=${limit}`).then(r => r.json()),
    staleTime: 300_000, // 5 minutes
  });

// New games
export const useNewGames = (limit = 10) =>
  useQuery({
    queryKey: ['games', 'new', limit],
    queryFn: () => fetch(`/api/games/new?limit=${limit}`).then(r => r.json()),
    staleTime: 300_000,
  });
```

---

### 6.2 Game Launch Hook

```typescript
// hooks/useGameLaunch.ts
import { useMutation } from '@tanstack/react-query';
import { useAuth } from './useAuth';

interface LaunchOptions {
  mode?: 'real' | 'demo';
  openIn?: 'iframe' | 'newTab' | 'modal';
}

export const useGameLaunch = () => {
  const { token, playerId } = useAuth();

  const launchMutation = useMutation({
    mutationFn: async ({ gameId, mode = 'real' }: { gameId: string; mode?: 'real' | 'demo' }) => {
      const response = await fetch(`/api/games/${gameId}/launch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-player-id': playerId,
        },
        body: JSON.stringify({ mode }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to launch game');
      }

      return response.json();
    },
  });

  const launch = async (gameId: string, options: LaunchOptions = {}) => {
    const { mode = 'real', openIn = 'newTab' } = options;

    try {
      const { gameUrl, sessionId } = await launchMutation.mutateAsync({ gameId, mode });

      switch (openIn) {
        case 'newTab':
          window.open(gameUrl, '_blank', 'noopener,noreferrer');
          break;
        case 'iframe':
          return { gameUrl, sessionId }; // Return for iframe rendering
        case 'modal':
          return { gameUrl, sessionId }; // Return for modal rendering
      }

      return { sessionId };
    } catch (error) {
      // Handle popup blocker
      if (error instanceof Error && error.message.includes('popup')) {
        // Fallback: show URL to user
      }
      throw error;
    }
  };

  return {
    launch,
    isLoading: launchMutation.isPending,
    error: launchMutation.error,
  };
};
```

---

### 6.3 Game Card Component

```tsx
// components/GameCard.tsx
interface GameCardProps {
  game: Game;
  onPlay?: (mode: 'real' | 'demo') => void;
}

export const GameCard: React.FC<GameCardProps> = ({ game, onPlay }) => {
  const { launch, isLoading } = useGameLaunch();

  const handlePlay = (mode: 'real' | 'demo') => {
    launch(game.id, { mode });
    onPlay?.(mode);
  };

  return (
    <div className="game-card">
      {/* Thumbnail with lazy loading */}
      <div className="game-card__thumbnail">
        <img
          src={game.metadata.thumbnail || `/games/${game.slug}/thumb.jpg`}
          alt={game.name}
          loading="lazy"
        />

        {/* Badges */}
        <div className="game-card__badges">
          {game.isNew && <span className="badge badge--new">NEW</span>}
          {game.isFeatured && <span className="badge badge--hot">HOT</span>}
        </div>

        {/* Hover overlay */}
        <div className="game-card__overlay">
          <button
            onClick={() => handlePlay('real')}
            disabled={isLoading}
            className="btn btn--primary"
          >
            {isLoading ? 'Loading...' : 'Play Now'}
          </button>

          {game.isDemo && (
            <button
              onClick={() => handlePlay('demo')}
              className="btn btn--secondary"
            >
              Demo
            </button>
          )}
        </div>
      </div>

      {/* Info */}
      <div className="game-card__info">
        <h3 className="game-card__title">{game.name}</h3>
        <span className="game-card__provider">{game.provider?.name}</span>

        {game.rtp && (
          <span className="game-card__rtp">RTP: {game.rtp.toFixed(2)}%</span>
        )}
      </div>
    </div>
  );
};
```

---

### 6.4 Game Iframe Container

```tsx
// components/GameContainer.tsx
interface GameContainerProps {
  gameUrl: string;
  sessionId: string;
  onClose: () => void;
  onError: (error: Error) => void;
}

export const GameContainer: React.FC<GameContainerProps> = ({
  gameUrl,
  sessionId,
  onClose,
  onError,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    // Listen for game messages (exit, error, etc.)
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'GAME_EXIT') {
        onClose();
      }
      if (event.data.type === 'GAME_ERROR') {
        onError(new Error(event.data.message));
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onClose, onError]);

  return (
    <div className="game-container">
      <div className="game-container__header">
        <button onClick={onClose} className="btn-close">
          Exit Game
        </button>
      </div>

      <iframe
        ref={iframeRef}
        src={gameUrl}
        className="game-container__iframe"
        allow="autoplay; fullscreen"
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
      />
    </div>
  );
};
```

---

## 7. Error Handling

| Status | Code | Description | Frontend Action |
|--------|------|-------------|-----------------|
| 400 | BAD_REQUEST | Missing required field | Show validation error |
| 401 | UNAUTHORIZED | Invalid/expired token | Redirect to login |
| 403 | FORBIDDEN | Player restricted | Show restriction message |
| 404 | NOT_FOUND | Game not found | Show 404 page |
| 422 | INSUFFICIENT_FUNDS | Low balance | Prompt deposit |
| 503 | PROVIDER_UNAVAILABLE | Provider down | Show maintenance message |

```typescript
// Error handling utility
const handleGameError = (error: ApiError) => {
  switch (error.status) {
    case 401:
      router.push('/login?redirect=' + encodeURIComponent(location.pathname));
      break;
    case 422:
      showModal('deposit', { message: 'Insufficient balance. Please deposit to play.' });
      break;
    case 503:
      toast.error('This game is temporarily unavailable. Please try another game.');
      break;
    default:
      toast.error(error.message || 'Something went wrong');
  }
};
```

---

## 8. Best Practices

### Performance
- Lazy load game thumbnails
- Use `staleTime` in React Query (1-5 min for catalog)
- Prefetch game data on hover
- Implement infinite scroll for large catalogs

### UX
- Show loading skeleton during fetch
- Debounce search input (300ms)
- Show provider status indicator
- Display RTP/volatility badges

### Mobile
- Detect platform automatically
- Use fullscreen for game container
- Handle orientation changes
- Test touch interactions

### SEO
- Use slug-based URLs (`/games/book-of-dead`)
- Implement meta tags from game data
- Server-side render game pages
