# GamMatrix Core - Postman Collection

Complete Postman collection for testing the GamMatrix Core PAM Engine running on Minikube.

## Quick Start

### 1. Import into Postman

**Option A: Import Files**
1. Open Postman
2. Click **Import** button
3. Select both files:
   - `GamMatrix-Core-API.postman_collection.json`
   - `GamMatrix-Core.postman_environment.json`

**Option B: Drag & Drop**
- Drag both JSON files into Postman window

### 2. Select Environment
1. Click the environment dropdown (top right)
2. Select **"GamMatrix Core - Minikube"**

### 3. Update Base URL (if needed)

The collection is pre-configured with:
```
http://192.168.49.2:30001
```

**If using the Minikube tunnel instead:**
1. Go to **Environments** → **GamMatrix Core - Minikube**
2. Change `baseUrl` to: `http://127.0.0.1:62792` (or your tunnel URL)

## Access Methods

**IMPORTANT**: On Windows with Docker driver, NodePort doesn't work directly. Use one of these methods:

### Method 1: Port Forwarding (Recommended - Default in Collection)
```bash
kubectl port-forward -n applications svc/gammatrix-core 8001:8001
```
- **Base URL**: `http://localhost:8001`
- Terminal must stay open
- **This is pre-configured in the collection**

### Method 2: Minikube Tunnel
```bash
minikube service gammatrix-core -n applications --url
```
- Returns: `http://127.0.0.1:<random-port>`
- Update `baseUrl` in environment with the URL shown
- Terminal must stay open

### Method 3: Direct NodePort (Linux/Mac only)
```
Base URL: http://192.168.49.2:30001
```
- Doesn't work on Windows Docker driver
- Works on Linux and Mac

## Testing Flow

### Step 1: Register a Player
1. Open **Authentication** → **Register Player**
2. Click **Send**
3. The `playerId` and `access_token` are automatically saved to environment variables

### Step 2: Login
1. Open **Authentication** → **Login**
2. Click **Send**
3. The `access_token` and `refresh_token` are automatically saved

### Step 3: Get Player Wallets
1. Open **Wallet Operations** → **Get Player Wallets**
2. Click **Send**
3. The `walletId` is automatically saved from the first wallet

### Step 4: Check Balance
1. Open **Wallet Operations** → **Get Wallet Balance**
2. Click **Send**
3. View the current balance

### Step 5: Test Other Endpoints
All authenticated endpoints will automatically use the saved `access_token` in the Authorization header.

## Collection Structure

### Authentication (4 endpoints)
- Register Player
- Login
- Refresh Token
- Logout

### Player Management (5 endpoints)
- Get Player
- Update Player
- Suspend Player
- Activate Player
- Delete Player

### Wallet Operations (5 endpoints)
- Get Player Wallets
- Get Wallet Details
- Get Wallet Balance
- Reserve Funds
- Release Funds

### Transactions (2 endpoints)
- Get Wallet Transactions
- Get Transaction Details

### KYC (3 endpoints)
- Get Player KYC Documents
- Verify KYC Document
- Reject KYC Document

### Health Checks (2 endpoints)
- Liveness Probe
- Readiness Probe

## Environment Variables

These variables are automatically set by test scripts:

| Variable | Description | Auto-populated |
|----------|-------------|----------------|
| `baseUrl` | API base URL | Manual |
| `playerId` | Current player ID | Register/Login |
| `access_token` | JWT access token | Login |
| `refresh_token` | JWT refresh token | Login |
| `walletId` | Wallet ID | Get Player Wallets |
| `transactionId` | Transaction ID | Manual |
| `kycDocumentId` | KYC document ID | Manual |

## Swagger UI (Alternative)

Access interactive API documentation:
```
http://192.168.49.2:30001/api/docs
```

## Troubleshooting

### Cannot connect to service
```bash
# Check if pod is running
kubectl get pods -n applications

# Check service
kubectl get svc -n applications gammatrix-core

# Check logs
kubectl logs -n applications -l app=gammatrix-core
```

### Get Minikube IP
```bash
minikube ip
```

### Test connectivity
```bash
curl http://192.168.49.2:30001/api/v1/health/live
```

Expected response:
```json
{"status": "ok"}
```

## Sample Responses

### Register Player
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "player@test.com",
  "username": "player123",
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### Login
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_in": 900
}
```

### Get Wallet Balance
```json
{
  "walletId": "wallet-uuid",
  "currency": "USD",
  "balance": 1000.00,
  "reservedBalance": 50.00,
  "availableBalance": 950.00
}
```

## Notes

- All POST/PUT requests require `Content-Type: application/json` header
- Protected routes require `Authorization: Bearer {access_token}` header
- Tokens expire after 15 minutes (configurable)
- Use the **Refresh Token** endpoint to get a new access token
- The collection includes automatic token and ID extraction via test scripts

---

**Service**: GamMatrix Core PAM Engine
**Version**: 1.0.0
**Namespace**: applications
**Port**: 30001 (NodePort)
