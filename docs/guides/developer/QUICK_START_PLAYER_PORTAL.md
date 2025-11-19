# Quick Start: NexusGames Player Portal with Backend Integration

## 🎯 Goal

Get the Player Portal running and connected to your microservices backend (gammatrix-core, casino-engine, money-matrix) via Kong API Gateway.

## ✅ Prerequisites Checklist

Before starting, ensure you have:

- [x] **Minikube running** with all backend services deployed
- [x] **Kong Gateway** operational on ports 8000/8001
- [x] **GamMatrix Core** running (player auth & wallets)
- [x] **Casino Engine** running (games catalog)
- [x] **Money Matrix** running (payments)
- [x] **Node.js 20+** installed
- [x] **npm or pnpm** package manager

## 🚀 Quick Start (5 Minutes)

### Option 1: Automated Startup (Recommended)

```powershell
# Run the automated startup script
powershell -ExecutionPolicy Bypass -File .\scripts\start-player-portal.ps1
```

This script will:
1. ✓ Check Minikube status
2. ✓ Verify backend services are running
3. ✓ Setup Kong Gateway port forwarding
4. ✓ Install dependencies (if needed)
5. ✓ Start the Player Portal dev server

Then open: **http://localhost:3100**

### Option 2: Manual Startup

```bash
# 1. Verify services are running
kubectl get pods -n applications
kubectl get pods -n gateway

# 2. Setup Kong port forwarding (if not using minikube service)
minikube service kong-gateway -n gateway --url
# OR
kubectl port-forward -n gateway svc/kong-gateway 8000:8000 8001:8001

# 3. Navigate to player portal
cd agents/player-portal

# 4. Install dependencies (first time only)
npm install

# 5. Start development server
npm run dev:web

# 6. Open browser
# http://localhost:3100
```

## 🧪 Testing the Integration

### 1. Verify Backend Connectivity

```bash
# Test Kong Gateway
curl http://localhost:8001/status

# Test GamMatrix Core via Kong
curl http://localhost:8000/api/v1/health/live

# Test Casino Engine via Kong
curl http://localhost:8000/casino/games/featured

# Check Kong routes
curl http://localhost:8001/routes
```

### 2. Test Player Portal Features

#### a) **Player Registration** (GamMatrix Core)

1. Open http://localhost:3100
2. Click "Register now"
3. Fill in registration form:
   - Email: `test@example.com`
   - Username: `testplayer`
   - Password: `Password123!`
   - Currency: `USD`
4. Submit registration
5. ✅ Should create account in gammatrix-core

#### b) **Player Login** (GamMatrix Core)

1. Go to Login page
2. Enter credentials:
   - Email: `test@example.com`
   - Password: `Password123!`
3. Click "Sign In"
4. ✅ Should redirect to game lobby
5. ✅ Check browser DevTools → Application → Local Storage
   - Should see `auth-storage` with token and user

#### c) **Browse Games** (Casino Engine)

1. After login, navigate to Lobby
2. ✅ Should see games loaded from casino-engine
3. ✅ Should see categories: Slots, Table Games, Live Casino
4. ✅ Featured games carousel should display
5. Test search and filters

#### d) **Wallet Balance** (GamMatrix Core)

1. Navigate to Wallet page
2. ✅ Should display balance from gammatrix-core
3. ✅ Should show currency (USD)

#### e) **Launch Game** (Casino Engine)

1. Click on any game card
2. Click "Play Now"
3. ✅ Should receive game launch URL from casino-engine

## 🔧 Configuration Details

### Environment Variables

The player portal is pre-configured in `.env.local`:

```env
# Backend Integration
NEXT_PUBLIC_API_URL=http://localhost:8000        # Kong Gateway
NEXT_PUBLIC_WS_URL=ws://localhost:8007           # Data Hub WebSocket
NEXT_PUBLIC_DEMO_MODE=false                      # Use real backend

# Service Routes (via Kong)
# /api/v1/*     -> gammatrix-core :8001
# /casino/*     -> casino-engine  :3001
# /money/*      -> money-matrix   :8002
```

### API Routes Mapping

| Frontend Request | Kong Route | Backend Service | Backend Port |
|-----------------|------------|-----------------|--------------|
| `POST /api/v1/auth/login` | `/api/v1/*` | gammatrix-core | 8001 |
| `GET /casino/games` | `/casino/*` | casino-engine | 3001 |
| `POST /money/deposit` | `/money/*` | money-matrix | 8002 |
| `GET /affiliates` | `/affiliates/*` | partner-matrix | 8003 |

## 📊 Service Health Check

### Quick Health Check Script

```powershell
# Check all services
Write-Host "Kong Gateway..." -ForegroundColor Yellow
curl http://localhost:8001/status

Write-Host "`nGamMatrix Core..." -ForegroundColor Yellow
curl http://localhost:8000/api/v1/health/live

Write-Host "`nCasino Engine..." -ForegroundColor Yellow
curl http://localhost:8000/casino/games/featured

Write-Host "`nAll checks complete!" -ForegroundColor Green
```

### Expected Responses

**Kong Status:**
```json
{
  "database": { "reachable": true },
  "server": { "connections_accepted": 100 }
}
```

**GamMatrix Health:**
```json
{
  "status": "ok",
  "timestamp": "2025-11-18T..."
}
```

**Casino Games:**
```json
[
  {
    "id": "...",
    "name": "Crazy Time",
    "provider": { "name": "Evolution Gaming" },
    "featured": true
  }
]
```

## 🐛 Troubleshooting

### Issue: "Network Error" when logging in

**Cause:** Kong Gateway or GamMatrix Core not accessible

**Fix:**
```bash
# Check Kong is running
kubectl get pods -n gateway

# Setup port-forward
minikube service kong-gateway -n gateway --url

# Test direct connection
curl http://localhost:8000/api/v1/health/live
```

### Issue: Games not loading

**Cause:** Casino Engine not accessible or Kong route not configured

**Fix:**
```bash
# Check casino-engine is running
kubectl get pods -n applications -l app=casino-engine

# Check Kong route
curl http://localhost:8001/routes/casino-route

# Test casino-engine directly
curl http://localhost:8000/casino/games/featured
```

### Issue: 401 Unauthorized

**Cause:** Invalid or expired JWT token

**Fix:**
1. Clear browser local storage
2. Log out and log in again
3. Check token in DevTools → Application → Local Storage
4. Verify gammatrix-core is issuing tokens:
   ```bash
   curl -X POST http://localhost:8000/api/v1/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"test@example.com","password":"Password123!"}'
   ```

### Issue: CORS Errors

**Cause:** Kong CORS plugin not enabled

**Fix:**
```bash
# Enable CORS in Kong
curl -X POST http://localhost:8001/plugins \
  -H "Content-Type: application/json" \
  -d '{
    "name": "cors",
    "config": {
      "origins": ["http://localhost:3100"],
      "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      "headers": ["Authorization", "Content-Type"],
      "credentials": true,
      "max_age": 3600
    }
  }'
```

### Issue: Port 3100 already in use

**Fix:**
```bash
# Change port in package.json
# Edit: "dev": "next dev -p 3100" -> "next dev -p 3101"

# Or kill existing process
# Windows:
netstat -ano | findstr :3100
taskkill /PID <PID> /F

# Linux/Mac:
lsof -ti:3100 | xargs kill -9
```

## 📁 Project Structure

```
player-portal/
├── apps/
│   └── web/                        # Next.js web app
│       ├── src/
│       │   ├── app/               # Pages (Next.js App Router)
│       │   │   ├── auth/         # Login, Register
│       │   │   ├── lobby/        # Game lobby
│       │   │   ├── wallet/       # Wallet management
│       │   │   └── account/      # Account settings
│       │   ├── components/        # React components
│       │   ├── lib/
│       │   │   ├── apiClient.ts  # ✨ Backend API client
│       │   │   ├── api.ts        # Wrapper with mock fallback
│       │   │   └── mockApi.ts    # Mock data for demo mode
│       │   ├── store/
│       │   │   ├── authStore.ts  # Authentication state
│       │   │   └── walletStore.ts # Wallet state
│       │   └── styles/           # Global styles
│       ├── .env.local            # ✨ Backend configuration
│       └── package.json
├── packages/
│   ├── types/                     # Shared TypeScript types
│   └── utils/                     # Shared utilities
├── BACKEND_INTEGRATION.md        # ✨ Integration guide
└── package.json
```

## 🎮 Demo vs Real Backend Mode

### Demo Mode (No Backend Required)

```env
NEXT_PUBLIC_DEMO_MODE=true
```

- Uses mock data
- No API calls to backend
- Good for UI development
- Fake authentication
- Static game catalog

### Real Backend Mode (Production-like)

```env
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_API_URL=http://localhost:8000
```

- Live API calls to microservices
- Real authentication with JWT
- Dynamic game catalog from casino-engine
- Real wallet balances
- Transaction history

## 📚 Next Steps

### Phase 1: Basic Features ✅
- [x] Player registration and login
- [x] Game lobby with search/filter
- [x] Wallet balance display
- [x] Game launch

### Phase 2: Enhanced Features
- [ ] Deposit/Withdrawal flows (Money Matrix integration)
- [ ] Transaction history
- [ ] Real-time balance updates (WebSocket)
- [ ] Profile management

### Phase 3: Advanced Features
- [ ] Bonus system (when bonus-engine deployed)
- [ ] Sports betting (when odds-matrix deployed)
- [ ] Responsible gaming tools
- [ ] KYC verification flow

### Phase 4: Additional Frontends
- [ ] Admin Portal integration
- [ ] Operator Dashboard integration
- [ ] White Label Engine setup

## 📖 Additional Documentation

- **Backend Integration Details:** [BACKEND_INTEGRATION.md](./agents/player-portal/BACKEND_INTEGRATION.md)
- **Player Portal README:** [agents/player-portal/README.md](./agents/player-portal/README.md)
- **System Status:** [CURRENT_STATUS.md](./CURRENT_STATUS.md)
- **Kong Setup:** [KONG_SETUP_COMPLETE.md](./KONG_SETUP_COMPLETE.md)
- **Deployment Guide:** [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)

## 🆘 Getting Help

**Service Status:**
```bash
# Check all pods
kubectl get pods --all-namespaces

# Check specific service logs
kubectl logs -n applications -l app=gammatrix-core --tail=50
kubectl logs -n applications -l app=casino-engine --tail=50
kubectl logs -n gateway -l app=kong-gateway --tail=50
```

**API Debugging:**
- Check browser DevTools → Network tab
- Check browser Console for errors
- Enable debug logging in apiClient.ts (already enabled in dev mode)

**Common Issues:**
- See [Troubleshooting](#-troubleshooting) section above
- Check [CURRENT_STATUS.md](./CURRENT_STATUS.md) for service health

---

## ✅ Success Checklist

When everything is working, you should be able to:

- [ ] Start player portal without errors
- [ ] Register a new player account
- [ ] Login with created credentials
- [ ] See JWT token in browser local storage
- [ ] Browse games from casino-engine
- [ ] Search and filter games
- [ ] View wallet balance
- [ ] See transaction history
- [ ] Launch a game (get game URL)
- [ ] Logout successfully

**Congratulations! Your NexusGames Player Portal is now connected to the backend! 🎉**
