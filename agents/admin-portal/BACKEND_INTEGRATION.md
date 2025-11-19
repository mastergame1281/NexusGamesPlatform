# Admin Portal - Backend Integration Guide

**Date:** 2025-11-18
**Status:** ✅ **READY FOR BACKEND INTEGRATION**

---

## 📋 Overview

The NexusGames Admin Portal is now connected to the backend microservices via Kong API Gateway. Administrators can manage players, games, financial operations, and compliance through a unified interface.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────┐
│         Admin Portal (React + Vite)                  │
│               Port: 5173 (default)                   │
│                                                      │
│  ┌──────────────────────────────────────────────┐   │
│  │  Components (React + Material UI)            │   │
│  └────────────────┬──────────────────────────────┘   │
│                   ↓                                  │
│  ┌──────────────────────────────────────────────┐   │
│  │  Redux Store (Authentication State)          │   │
│  └────────────────┬──────────────────────────────┘   │
│                   ↓                                  │
│  ┌──────────────────────────────────────────────┐   │
│  │  authService (Business Logic)                │   │
│  └────────────────┬──────────────────────────────┘   │
│                   ↓                                  │
│  ┌──────────────────────────────────────────────┐   │
│  │  apiClient (HTTP Client with Axios)          │   │
│  │  - JWT token management                      │   │
│  │  - Request/response interceptors             │   │
│  │  - Automatic token refresh                   │   │
│  │  - Error handling                            │   │
│  └────────────────┬──────────────────────────────┘   │
└───────────────────┼──────────────────────────────────┘
                    ↓
        ┌───────────────────────┐
        │  Kong API Gateway     │
        │  Port: 8000 (Proxy)   │
        │  Port: 8001 (Admin)   │
        └───────┬────────────────┘
                ↓
    ┌───────────┴───────────────────┐
    ↓           ↓                   ↓
┌─────────┐ ┌────────┐ ┌──────────────┐
│GamMatrix│ │Casino  │ │Money Matrix  │
│  Core   │ │Engine  │ │              │
│  :8001  │ │ :3001  │ │   :8002      │
└─────────┘ └────────┘ └──────────────┘
```

---

## ✅ What Was Completed

### 1. **API Client** (`src/services/apiClient.ts`)

Comprehensive TypeScript API client with:
- JWT authentication with automatic token refresh
- Request/response interceptors
- Error handling and logging
- All admin endpoints defined

### 2. **Auth Service** (`src/services/authService.ts`)

Business logic layer for authentication:
- Admin login with backend validation
- Session management
- Profile loading
- Token storage

### 3. **Environment Configuration** (`.env.local`)

```env
VITE_API_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8007
VITE_ENV=development
```

### 4. **Updated LoginForm** (`src/features/auth/LoginForm.tsx`)

- Real backend API integration
- Loading states
- Error handling
- Redux state management

---

## 🔌 API Endpoints

### Authentication (GamMatrix Core)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/auth/admin/login` | Admin login |
| POST | `/api/v1/auth/admin/logout` | Admin logout |
| GET | `/api/v1/auth/admin/profile` | Get admin profile |
| POST | `/api/v1/auth/admin/refresh` | Refresh access token |

### Player Management (GamMatrix Core)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/players` | List players with filters |
| GET | `/api/v1/players/:id` | Get player details |
| PUT | `/api/v1/players/:id` | Update player |
| PUT | `/api/v1/players/:id/status` | Suspend/Activate player |
| GET | `/api/v1/wallets/:playerId` | Get player wallet |
| POST | `/api/v1/wallets/:playerId/adjust` | Manual balance adjustment |

### Game Management (Casino Engine)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/casino/games` | List all games |
| GET | `/casino/games/:id` | Get game details |
| PUT | `/casino/games/:id/status` | Enable/Disable game |
| PUT | `/casino/games/:id/featured` | Update featured status |
| GET | `/casino/providers` | List game providers |

### Financial Operations (Money Matrix)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/money/transactions` | List transactions |
| GET | `/money/transactions/:id` | Get transaction details |
| PUT | `/money/withdrawals/:id/status` | Approve/Reject withdrawal |
| GET | `/money/reports` | Financial reports |

### Dashboard (GamMatrix Core)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/admin/dashboard` | Dashboard statistics |

### Compliance (GamMatrix Core)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/compliance/kyc/pending` | Pending KYC verifications |
| PUT | `/api/v1/compliance/kyc/:id/status` | Approve/Reject KYC |

### Affiliate Management (Partner Matrix)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/affiliates/partners` | List partners |
| GET | `/affiliates/partners/:id` | Get partner details |
| PUT | `/affiliates/partners/:id/status` | Update partner status |

---

## 🚀 Getting Started

### Prerequisites

1. **Backend Services Running:**
   ```bash
   kubectl get pods -n applications
   kubectl get pods -n gateway
   ```

2. **Kong Gateway Port Forward:**
   ```bash
   kubectl port-forward -n gateway svc/kong-gateway 8000:8000 8001:8001
   ```

### Installation

```bash
cd agents/admin-portal

# Install dependencies
npm install

# Start development server
npm run dev
```

The Admin Portal will start on http://localhost:5173 (or next available port).

---

## 🧪 Testing

### Test Admin Login

**Note:** The backend currently uses the same authentication system as the player portal. For now, you can test with a registered player account, but production should have separate admin authentication.

```bash
# Option 1: Test with demo admin login (if backend has admin users)
Email: admin@nexusgames.com
Password: Admin123!

# Option 2: Create admin user via backend API
curl -X POST http://localhost:8000/api/v1/auth/admin/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@test.com",
    "password": "Admin123!",
    "name": "Admin User",
    "role": "admin",
    "permissions": ["all"]
  }'
```

### Test Flow

1. **Open Admin Portal:** http://localhost:5173
2. **Login:** Enter admin credentials
3. **Verify:**
   - Redirects to `/dashboard`
   - Token stored in localStorage
   - User info in Redux store
4. **Test Pages:**
   - Dashboard
   - Players list
   - Games management
   - Financial operations

---

## 📝 Usage Examples

### Login

```typescript
import authService from './services/authService';

const handleLogin = async () => {
  try {
    const { user, token } = await authService.login({
      email: 'admin@test.com',
      password: 'Admin123!'
    });
    console.log('Logged in as:', user);
  } catch (error) {
    console.error('Login failed:', error.message);
  }
};
```

### Get Players List

```typescript
import adminApiClient from './services/apiClient';

const fetchPlayers = async () => {
  try {
    const players = await adminApiClient.getPlayers({
      status: 'ACTIVE',
      page: 1,
      limit: 20
    });
    console.log('Players:', players);
  } catch (error) {
    console.error('Failed to fetch players:', error);
  }
};
```

### Approve Withdrawal

```typescript
import adminApiClient from './services/apiClient';

const approveWithdrawal = async (withdrawalId: string) => {
  try {
    await adminApiClient.updateWithdrawalStatus(
      withdrawalId,
      'APPROVED'
    );
    console.log('Withdrawal approved');
  } catch (error) {
    console.error('Failed to approve withdrawal:', error);
  }
};
```

---

## 🔐 Authentication Flow

### Initial Login

```
1. User enters credentials
   ↓
2. LoginForm calls authService.login()
   ↓
3. authService calls apiClient.adminLogin()
   ↓
4. POST /api/v1/auth/admin/login
   ↓
5. Backend validates credentials
   ↓
6. Returns { accessToken, refreshToken, admin }
   ↓
7. Tokens stored in localStorage
   ↓
8. Redux store updated
   ↓
9. Redirect to /dashboard
```

### Subsequent Requests

```
1. Component calls apiClient method
   ↓
2. Request interceptor adds Authorization header
   ↓
3. Request sent with Bearer token
   ↓
4. If 401 response → Auto token refresh
   ↓
5. Retry original request
   ↓
6. If refresh fails → Logout and redirect to login
```

---

## 🛡️ Security Features

### Token Management
- JWT access token with short expiration (15 min)
- Refresh token with longer expiration (7 days)
- Automatic token refresh on 401 errors
- Secure token storage in localStorage

### Request Security
- HTTPS in production
- CORS configured in Kong Gateway
- Authorization header on all protected requests
- Request timeout (30 seconds)

### Error Handling
- Network error detection
- API error formatting
- Automatic logout on auth failure
- User-friendly error messages

---

## 🔧 Configuration

### Vite Config (`vite.config.ts`)

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
});
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_URL` | `http://localhost:8000` | Kong Gateway URL |
| `VITE_WS_URL` | `ws://localhost:8007` | WebSocket URL (Data Hub) |
| `VITE_ENV` | `development` | Environment mode |

---

## 🐛 Troubleshooting

### Issue: CORS Errors

**Solution:** Enable CORS in Kong Gateway
```bash
curl -X POST http://localhost:8001/plugins \
  -H "Content-Type: application/json" \
  -d '{
    "name": "cors",
    "config": {
      "origins": ["http://localhost:5173"],
      "credentials": true
    }
  }'
```

### Issue: Network Error

**Check:**
```bash
# Kong Gateway accessible?
curl http://localhost:8000

# Port forward running?
kubectl get pods -n gateway
```

### Issue: 401 Unauthorized

**Possible causes:**
- Invalid credentials
- Token expired
- Admin user doesn't exist

**Solution:**
```bash
# Check backend logs
kubectl logs -n applications -l app=gammatrix-core --tail=50

# Verify admin user exists
curl http://localhost:8000/api/v1/auth/admin/profile \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## 📊 Next Steps

### Immediate
- [ ] Create admin users in backend
- [ ] Test all admin endpoints
- [ ] Implement role-based permissions UI
- [ ] Add data tables for player management

### Future Enhancements
- [ ] Real-time updates via WebSocket (Data Hub)
- [ ] Advanced filtering and search
- [ ] Export reports to CSV/PDF
- [ ] Audit logs for admin actions
- [ ] Two-factor authentication
- [ ] IP whitelisting

---

## 📁 File Structure

```
agents/admin-portal/
├── src/
│   ├── services/
│   │   ├── apiClient.ts        # HTTP client for all API calls
│   │   └── authService.ts      # Authentication business logic
│   ├── features/
│   │   └── auth/
│   │       ├── authSlice.ts    # Redux auth state
│   │       └── LoginForm.tsx   # Login UI component
│   ├── store/
│   │   └── index.ts            # Redux store configuration
│   ├── pages/
│   │   ├── LoginPage.tsx
│   │   ├── DashboardPage.tsx
│   │   ├── PlayersPage.tsx
│   │   ├── GamesPage.tsx
│   │   ├── FinancialPage.tsx
│   │   ├── CompliancePage.tsx
│   │   └── ReportsPage.tsx
│   └── hooks/
│       └── useAppDispatch.ts
├── .env.local                  # Environment variables
├── package.json
└── BACKEND_INTEGRATION.md      # This file
```

---

## 🔗 Related Documentation

- [Player Portal Integration](../../FRONTEND_BACKEND_INTEGRATION_SUMMARY.md)
- [Kong Gateway Setup](../../KONG_SETUP_COMPLETE.md)
- [Current System Status](../../CURRENT_STATUS.md)
- [Project Instructions](../../PROJECT_INSTRUCTIONS.md)

---

**The Admin Portal is now ready for backend integration! Install dependencies, start the dev server, and test admin authentication.** 🎉
