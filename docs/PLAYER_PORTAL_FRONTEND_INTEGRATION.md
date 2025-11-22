# Player Portal Frontend Integration Guide

## API Configuration

### Environment Variables
```env
# API Base URL (Azure Staging)
NEXT_PUBLIC_API_URL=http://135.171.244.223

# Or for Vite/React
VITE_API_URL=http://135.171.244.223
```

### CORS Configured Origins
- `http://localhost:3100` (development)
- `http://localhost:3000` (fallback)

---

## Authentication API

### Register Player
```http
POST /gammatrix/api/v1/auth/register
Content-Type: application/json

{
  "email": "player@example.com",
  "password": "Password123!",
  "username": "player1",
  "firstName": "John",
  "lastName": "Doe",
  "dateOfBirth": "1990-01-15",
  "country": "US",
  "phone": "+15551234567",
  "locale": "en",
  "currency": "USD",
  "timezone": "UTC"
}
```

**Response:**
```json
{
  "id": "uuid",
  "email": "player@example.com",
  "username": "player1",
  "firstName": "John",
  "lastName": "Doe",
  "status": "PENDING_VERIFICATION",
  "vipTier": "BRONZE",
  "createdAt": "2025-11-22T18:27:50.056Z"
}
```

### Login
```http
POST /gammatrix/api/v1/auth/login
Content-Type: application/json

{
  "email": "player@example.com",
  "password": "Password123!"
}
```

**Response:**
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIs...",
  "player": {
    "id": "uuid",
    "email": "player@example.com",
    "username": "player1",
    "firstName": "John",
    "lastName": "Player"
  }
}
```

### Refresh Token
```http
POST /gammatrix/api/v1/auth/refresh
Content-Type: application/json

{
  "refreshToken": "eyJhbGciOiJIUzI1NiIs..."
}
```

### Logout
```http
POST /gammatrix/api/v1/auth/logout
Authorization: Bearer <accessToken>
```

---

## Player API (Requires Auth)

### Get Player Profile
```http
GET /gammatrix/api/v1/players/:playerId
Authorization: Bearer <accessToken>
```

### Update Player
```http
PUT /gammatrix/api/v1/players/:playerId
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "firstName": "John",
  "lastName": "Updated"
}
```

---

## Wallet API (Requires Auth)

### Get Player Wallets
```http
GET /gammatrix/api/v1/wallets/player/:playerId
Authorization: Bearer <accessToken>
```

### Get Wallet Balance
```http
GET /gammatrix/api/v1/wallets/:walletId/balance
Authorization: Bearer <accessToken>
```

---

## Health Endpoints (No Auth)

| Service | Endpoint |
|---------|----------|
| gammatrix-core | `GET /gammatrix/health` |
| casino-engine | `GET /casino/health` |
| bonus-engine | `GET /bonus/health` |
| money-matrix | `GET /money/health` |

---

## Test Account

```
Email: testplayer@nexusgames.com
Password: TestPlayer123!
Player ID: f0e2ff2d-24ed-4694-bdc5-343406f90034
```

---

## TypeScript API Client Example

```typescript
// api/client.ts
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://135.171.244.223';

interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  player: {
    id: string;
    email: string;
    username: string;
    firstName: string;
    lastName: string;
  };
}

interface RegisterPayload {
  email: string;
  password: string;
  username: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  country: string;
  phone: string;
  locale?: string;
  currency?: string;
  timezone?: string;
}

class ApiClient {
  private accessToken: string | null = null;

  setToken(token: string) {
    this.accessToken = token;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'API Error');
    }

    return response.json();
  }

  // Auth
  async register(data: RegisterPayload) {
    return this.request('/gammatrix/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        locale: data.locale || 'en',
        currency: data.currency || 'USD',
        timezone: data.timezone || 'UTC',
      }),
    });
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    const response = await this.request<LoginResponse>(
      '/gammatrix/api/v1/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }
    );
    this.setToken(response.accessToken);
    return response;
  }

  async refreshToken(refreshToken: string): Promise<LoginResponse> {
    return this.request('/gammatrix/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  }

  async logout() {
    return this.request('/gammatrix/api/v1/auth/logout', {
      method: 'POST',
    });
  }

  // Player
  async getPlayer(playerId: string) {
    return this.request(`/gammatrix/api/v1/players/${playerId}`);
  }

  // Wallet
  async getWallets(playerId: string) {
    return this.request(`/gammatrix/api/v1/wallets/player/${playerId}`);
  }

  async getWalletBalance(walletId: string) {
    return this.request(`/gammatrix/api/v1/wallets/${walletId}/balance`);
  }

  // Health
  async healthCheck() {
    return this.request('/gammatrix/health');
  }
}

export const api = new ApiClient();
```

---

## React Hook Example

```typescript
// hooks/useAuth.ts
import { useState, useCallback } from 'react';
import { api } from '../api/client';

export function useAuth() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.login(email, password);
      setUser(response.player);
      localStorage.setItem('accessToken', response.accessToken);
      localStorage.setItem('refreshToken', response.refreshToken);
      return response;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
    }
  }, []);

  return { user, loading, error, login, logout };
}
```

---

## Known Limitations

1. **Game Catalog** - `/casino/games/*` endpoints not available (casino-engine runs provider-integration only)
2. **Bonus API** - Needs endpoint verification
3. **Money Matrix** - Direct wallet endpoints need verification

---

## Adding Production Domain

When ready for production, update Kong CORS:
```bash
kubectl run cors-update --image=curlimages/curl --rm -it --restart=Never -n gateway -- \
  curl -X PATCH http://kong-admin:8001/plugins/<plugin-id> \
  -d "config.origins[]=http://localhost:3100" \
  -d "config.origins[]=https://your-production-domain.com"
```

Current CORS plugin ID: `ebec54b2-06a9-4788-a31c-1547a2229164`
