# Player Portal - Backend Integration Guide

## Overview

The Player Portal connects to NexusGames microservices backend through **Kong API Gateway** as a single entry point. All API requests are routed through Kong on `http://localhost:8000`.

## Architecture

```
Player Portal (Next.js)
         ↓
    Kong Gateway (:8000)
         ↓
    ┌─────────────┴──────────────┐
    ↓            ↓               ↓
gammatrix    casino-engine   money-matrix
  :8001          :3001          :8002
```

## Prerequisites

### Required Services Running on Minikube

Before starting the player portal, ensure these services are operational:

1. **Kong Gateway** (Port 8000/8001)
   - Admin API: http://localhost:8001
   - Proxy API: http://localhost:8000

2. **GamMatrix Core** (Port 8001)
   - Player authentication & accounts
   - Wallet management

3. **Casino Engine** (Port 3001)
   - Game catalog
   - Provider integration

4. **Money Matrix** (Port 8002)
   - Payment processing
   - Transaction history

5. **Data Hub** (Port 8007) - Optional
   - WebSocket for real-time updates

### Check Service Health

```bash
# Check Kong Gateway
curl http://localhost:8001/status

# Check GamMatrix Core
kubectl port-forward -n applications svc/gammatrix-core 8001:8001
curl http://localhost:8001/api/v1/health/live

# Check Casino Engine
kubectl port-forward -n applications svc/casino-engine 3001:3001
curl http://localhost:3001/health

# Check if Kong routes are configured
curl http://localhost:8001/services
curl http://localhost:8001/routes
```

## Configuration

### 1. Environment Variables

The player portal is pre-configured to connect to the backend. Check `.env.local`:

```bash
# Kong Gateway (Single Entry Point)
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8007
NEXT_PUBLIC_CDN_URL=http://localhost:9000

# Demo Mode (false = use real backend)
NEXT_PUBLIC_DEMO_MODE=false
```

### 2. Kong Routes Configuration

Ensure Kong has these routes configured:

| Route Path | Target Service | Target URL |
|------------|----------------|------------|
| `/api/v1/*` | gammatrix-core | `http://gammatrix-core.applications.svc.cluster.local:8001` |
| `/casino/*` | casino-engine | `http://casino-engine.applications.svc.cluster.local:3001` |
| `/money/*` | money-matrix | `http://money-matrix.applications.svc.cluster.local:8002` |

**Verify Kong Routes:**
```bash
# List all routes
curl http://localhost:8001/routes

# Check specific route
curl http://localhost:8001/routes/casino-route
```

## API Integration

### API Client Architecture

The player portal uses a layered API client:

```
Component
    ↓
api.ts (Wrapper with mock fallback)
    ↓
apiClient.ts (Real backend integration)
    ↓
Kong Gateway
    ↓
Microservices
```

### Key Files

1. **`src/lib/apiClient.ts`** - Main API client with all backend endpoints
2. **`src/lib/api.ts`** - Backward-compatible wrapper (supports demo mode)
3. **`src/store/authStore.ts`** - Authentication state management (Zustand)
4. **`src/store/walletStore.ts`** - Wallet state management

## API Endpoints

### Authentication (via GamMatrix Core)

```typescript
// Login
POST /api/v1/auth/login
Body: { email: string, password: string }
Response: { accessToken, refreshToken, user }

// Register
POST /api/v1/auth/register
Body: { email, username, password, currency, ... }
Response: { accessToken, refreshToken, user }

// Logout
POST /api/v1/auth/logout

// Get Profile
GET /api/v1/auth/profile
```

### Games (via Casino Engine)

```typescript
// Get all games with filters
GET /casino/games?page=1&limit=20&category=slots

// Get featured games
GET /casino/games/featured

// Get popular games
GET /casino/games/popular

// Get new games
GET /casino/games/new

// Get game by slug
GET /casino/games/slug/:slug

// Launch game
POST /casino/games/:id/launch
Body: { mode: 'real' | 'demo' }
```

### Wallet (via GamMatrix Core)

```typescript
// Get balance
GET /api/v1/wallets/:playerId

// Get transactions
GET /money/transactions?page=1&limit=20
```

### Payments (via Money Matrix)

```typescript
// Deposit
POST /money/deposit
Body: { amount: number, paymentMethod: string }

// Withdraw
POST /money/withdraw
Body: { amount: number, paymentMethod: string }
```

## Usage Examples

### 1. Login Flow

```typescript
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

async function handleLogin(email: string, password: string) {
  try {
    const response = await api.login(email, password);

    // Store auth state
    const login = useAuthStore.getState().login;
    login(response.accessToken, response.user);

    // Redirect to lobby
    router.push('/lobby');
  } catch (error) {
    console.error('Login failed:', error);
  }
}
```

### 2. Fetch Games

```typescript
import { api } from '@/lib/api';
import { useState, useEffect } from 'react';

function GameLobby() {
  const [games, setGames] = useState([]);

  useEffect(() => {
    async function loadGames() {
      const response = await api.getGames({
        category: 'slots',
        page: 1,
        limit: 20
      });
      setGames(response.games);
    }

    loadGames();
  }, []);

  return (
    <div>
      {games.map(game => (
        <GameCard key={game.id} game={game} />
      ))}
    </div>
  );
}
```

### 3. Get Wallet Balance

```typescript
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';

async function getBalance() {
  const user = useAuthStore.getState().user;

  if (!user) return;

  const balance = await api.getBalance();
  console.log('Balance:', balance);
}
```

## Development Workflow

### Starting the Player Portal

```bash
# Navigate to player portal
cd agents/player-portal

# Install dependencies (first time)
npm install

# Start development server
npm run dev:web

# Open browser
# http://localhost:3100
```

### Demo Mode vs Real Backend

**Demo Mode (Mock Data):**
```bash
# .env.local
NEXT_PUBLIC_DEMO_MODE=true
```
- Uses mock data
- No backend required
- Good for UI development

**Real Backend:**
```bash
# .env.local
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_API_URL=http://localhost:8000
```
- Connects to real microservices
- Requires all services running
- Full functionality

## Testing the Integration

### 1. Manual Testing Checklist

```bash
# ✓ Kong Gateway is accessible
curl http://localhost:8000

# ✓ Can register new player
curl -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "username": "testplayer",
    "password": "Password123!",
    "currency": "USD"
  }'

# ✓ Can login
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Password123!"
  }'

# ✓ Can fetch games
curl http://localhost:8000/casino/games/featured

# ✓ Can get wallet balance (need auth token)
curl http://localhost:8000/api/v1/wallets/{playerId} \
  -H "Authorization: Bearer {token}"
```

### 2. E2E Testing Flow

1. **Open Player Portal:** http://localhost:3100
2. **Register:** Click "Register" → Fill form → Submit
3. **Login:** Enter credentials → Submit
4. **Browse Games:** Go to Lobby → See games from casino-engine
5. **Check Wallet:** Go to Wallet → See balance from gammatrix-core
6. **Launch Game:** Click on a game → Should get game URL

## Troubleshooting

### Issue: "Network Error" on API calls

**Cause:** Kong Gateway or backend services not accessible

**Solution:**
```bash
# Check Kong is running
minikube service kong-gateway -n gateway --url

# Port-forward if needed
kubectl port-forward -n gateway svc/kong-gateway 8000:8000 8001:8001
```

### Issue: 401 Unauthorized

**Cause:** JWT token expired or invalid

**Solution:**
- Check token in browser DevTools → Application → Local Storage
- Try logging out and logging in again
- Verify gammatrix-core is issuing valid tokens

### Issue: Games not loading

**Cause:** Casino-engine not accessible via Kong

**Solution:**
```bash
# Check casino route in Kong
curl http://localhost:8001/routes/casino-route

# Test casino-engine directly
kubectl port-forward -n applications svc/casino-engine 3001:3001
curl http://localhost:3001/games/featured

# Test via Kong
curl http://localhost:8000/casino/games/featured
```

### Issue: CORS Errors

**Cause:** Kong not configured for CORS

**Solution:**
```bash
# Enable CORS plugin in Kong
curl -X POST http://localhost:8001/plugins \
  -H "Content-Type: application/json" \
  -d '{
    "name": "cors",
    "config": {
      "origins": ["http://localhost:3100"],
      "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      "headers": ["Authorization", "Content-Type"],
      "credentials": true
    }
  }'
```

## Next Steps

### Phase 1: Basic Integration ✅
- [x] Configure environment variables
- [x] Create API client
- [x] Connect authentication
- [x] Connect games catalog

### Phase 2: Full Feature Integration
- [ ] Integrate wallet operations with money-matrix
- [ ] Add real-time balance updates via WebSocket
- [ ] Connect transaction history
- [ ] Add payment deposit/withdrawal flows

### Phase 3: Advanced Features
- [ ] Implement bonus system (when bonus-engine ready)
- [ ] Add sports betting (when odds-matrix ready)
- [ ] Integrate compliance features
- [ ] Add analytics tracking

## Support

**Common Issues:**
- Backend Services: See `CURRENT_STATUS.md`
- Kong Setup: See `KONG_SETUP_COMPLETE.md`
- Deployment: See `DEPLOYMENT_GUIDE.md`

**Development:**
- Frontend: This document
- Backend APIs: Each service's Swagger/OpenAPI docs

## Additional Resources

- [Player Portal README](./README.md)
- [NexusGames Project Instructions](../../PROJECT_INSTRUCTIONS.md)
- [Current System Status](../../CURRENT_STATUS.md)
- [Kong Gateway Setup](../../KONG_SETUP_COMPLETE.md)
