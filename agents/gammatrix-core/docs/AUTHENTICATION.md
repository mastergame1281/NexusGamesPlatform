# Gammatrix Core Authentication & Security

## Overview

Gammatrix Core implements multiple authentication mechanisms to support both player-facing and service-to-service communication.

---

## Authentication Methods

### 1. JWT Bearer Authentication (Player/Admin)

Used for player and admin authentication via the `JwtAuthGuard`.

**Flow:**
```
1. Player calls POST /auth/login with credentials
2. Server validates credentials and returns JWT tokens
3. Player includes accessToken in subsequent requests
4. Server validates JWT signature and expiry
```

**Headers:**
```http
Authorization: Bearer <access-token>
```

**JWT Payload Structure:**
```json
{
  "sub": "player-uuid",
  "email": "player@example.com",
  "tenantId": "default",
  "type": "player",
  "iat": 1705312000,
  "exp": 1705312900
}
```

**Token Lifetimes:**
| Token Type | Lifetime | Configurable Via |
|------------|----------|------------------|
| Access Token | 15 minutes | `JWT_EXPIRES_IN` |
| Refresh Token | 7 days | `JWT_REFRESH_EXPIRES_IN` |

### 2. Service-to-Service Authentication

Used for internal microservice communication via the `ServiceAuthGuard`.

**Authentication Options:**

**Option A: Internal API Key**
```http
X-Internal-Api-Key: <internal-api-key>
X-Service-Name: money-matrix
```

**Option B: Service JWT Token**
```http
Authorization: Bearer <service-jwt-token>
```

The `ServiceAuthGuard` accepts either method, providing flexibility for different integration patterns.

**Internal API Key Configuration:**
```yaml
# Environment variable
INTERNAL_API_KEY=your-secure-api-key-here
```

---

## Guard Implementation

### JwtAuthGuard

Located: `src/modules/auth/guards/jwt-auth.guard.ts`

Used for:
- Player profile access
- Player-initiated actions (logout, self-exclude)
- Admin endpoints

```typescript
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
async getProfile(@Req() req: any) {
  return req.user; // Contains decoded JWT payload
}
```

### ServiceAuthGuard

Located: `src/modules/auth/guards/service-auth.guard.ts`

Used for:
- Wallet operations (credit, debit, reserve)
- Transaction creation
- Player wallet queries from other services

```typescript
@UseGuards(ServiceAuthGuard)
@ApiHeader({ name: 'X-Internal-Api-Key', required: true })
async creditWallet(@Param('id') id: string, @Body() dto: CreditDto) {
  // Only accessible by authenticated services
}
```

### GuardModule

Located: `src/modules/auth/guards/guard.module.ts`

Shared module that provides `ServiceAuthGuard` with its dependencies (`JwtService`). Import this module in any module that uses `ServiceAuthGuard`.

```typescript
@Module({
  imports: [
    GuardModule, // Provides ServiceAuthGuard + JwtService
  ],
})
export class WalletModule {}
```

---

## Token Refresh Flow

```
┌──────────┐      ┌───────────────┐      ┌──────────────┐
│  Client  │      │ Gammatrix Core │      │   Database   │
└────┬─────┘      └───────┬───────┘      └──────┬───────┘
     │                    │                     │
     │ POST /auth/refresh │                     │
     │ {refreshToken}     │                     │
     │───────────────────>│                     │
     │                    │                     │
     │                    │ Validate refresh    │
     │                    │ token signature     │
     │                    │                     │
     │                    │ Check token in      │
     │                    │ sessions table      │
     │                    │────────────────────>│
     │                    │                     │
     │                    │ Valid session       │
     │                    │<────────────────────│
     │                    │                     │
     │                    │ Generate new        │
     │                    │ access token        │
     │                    │                     │
     │ {accessToken,      │                     │
     │  refreshToken,     │                     │
     │  expiresIn}        │                     │
     │<───────────────────│                     │
     │                    │                     │
```

---

## Session Management

Player sessions are tracked in the `sessions` table:

```sql
CREATE TABLE sessions (
  id UUID PRIMARY KEY,
  player_id UUID REFERENCES players(id),
  token_hash VARCHAR(64),
  ip_address INET,
  user_agent TEXT,
  expires_at TIMESTAMP,
  revoked BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);
```

**Session Limits:**
- Maximum concurrent sessions per player: 5
- Oldest session is revoked when limit exceeded

---

## Security Best Practices

### Password Hashing

Passwords are hashed using bcrypt with a cost factor of 10:

```typescript
const hashedPassword = await bcrypt.hash(password, 10);
```

### JWT Secret Management

**Development:**
```yaml
JWT_SECRET=dev-secret-change-in-production
```

**Production (Kubernetes):**
```yaml
apiVersion: v1
kind: Secret
metadata:
  name: gammatrix-core-jwt-secret
type: Opaque
data:
  JWT_SECRET: <base64-encoded-secret>
  JWT_REFRESH_SECRET: <base64-encoded-secret>
```

Generate production secrets:
```bash
# Generate 64-character random secret
openssl rand -hex 32

# Base64 encode for Kubernetes secret
echo -n "your-secret" | base64
```

### Request Validation

All incoming requests are validated using `class-validator`:

```typescript
export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;
}
```

### Rate Limiting

Authentication endpoints have stricter rate limits:

| Endpoint | Limit | Window |
|----------|-------|--------|
| POST /auth/login | 5 attempts | 15 minutes |
| POST /auth/register | 3 attempts | 1 hour |
| POST /auth/refresh | 30 requests | 1 minute |

---

## Service Integration Examples

### Money-Matrix Client

```typescript
// agents/money-matrix/src/clients/gammatrix-core.client.ts

@Injectable()
export class GammatrixCoreClient {
  constructor(
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
  ) {}

  private getHeaders(): Record<string, string> {
    return {
      'X-Internal-Api-Key': this.config.get('GAMMATRIX_API_KEY'),
      'X-Service-Name': 'money-matrix',
      'Content-Type': 'application/json',
    };
  }

  async creditWallet(walletId: string, amount: number, metadata: any) {
    const response = await this.httpService.axiosRef.post(
      `${this.baseUrl}/wallets/${walletId}/credit`,
      {
        amount,
        type: 'DEPOSIT',
        transactionId: metadata.transactionId,
        description: metadata.description,
        metadata,
      },
      { headers: this.getHeaders() },
    );
    return response.data;
  }
}
```

### Casino-Engine Client

```typescript
// Service-to-service call from casino-engine

async function debitPlayerWallet(walletId: string, betAmount: number, roundId: string) {
  const response = await fetch(`${GAMMATRIX_URL}/wallets/${walletId}/debit`, {
    method: 'POST',
    headers: {
      'X-Internal-Api-Key': process.env.GAMMATRIX_API_KEY,
      'X-Service-Name': 'casino-engine',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: betAmount,
      type: 'BET',
      transactionId: roundId,
      description: `Game bet - Round ${roundId}`,
    }),
  });

  if (!response.ok) {
    throw new Error(`Wallet debit failed: ${response.statusText}`);
  }

  return response.json();
}
```

---

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `JWT_SECRET` | Secret for signing access tokens | Required |
| `JWT_REFRESH_SECRET` | Secret for refresh tokens | Falls back to JWT_SECRET |
| `JWT_EXPIRES_IN` | Access token lifetime | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime | `7d` |
| `INTERNAL_API_KEY` | Key for service-to-service auth | Required |
| `BCRYPT_ROUNDS` | Password hashing cost factor | `10` |

---

## Troubleshooting

### Common Issues

**1. "Unauthorized" on service calls**
- Verify `X-Internal-Api-Key` header is set
- Check `INTERNAL_API_KEY` env var matches
- Ensure `GuardModule` is imported in the module

**2. "Token expired" errors**
- Use refresh token to get new access token
- Check server time synchronization
- Verify `JWT_EXPIRES_IN` configuration

**3. NestJS DI error for ServiceAuthGuard**
```
Nest can't resolve dependencies of the ServiceAuthGuard (?, ConfigService)
```
- Import `GuardModule` in the affected module
- GuardModule provides JwtService needed by ServiceAuthGuard

---

## Related Documentation

- [API Reference](./API-REFERENCE.md)
- [Kafka Events](./KAFKA-EVENTS.md)
- [Data Models](./DATA-MODELS.md)
