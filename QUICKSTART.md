# Quick Start Guide - Auth Service

Get the auth-service running locally in 5 minutes.

## Prerequisites

- Node.js 20+
- Docker & Docker Compose (recommended)
- PostgreSQL 15+ (or use Docker)
- Redis 7+ (or use Docker)

## Option 1: Docker Compose (Recommended)

Create `docker-compose.yml`:

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: auth_service
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data

  auth-service:
    build:
      context: ./agents/auth-service
      dockerfile: Dockerfile
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
      - PORT=3000
      - JWT_SECRET=dev-secret-change-in-production-32-chars-minimum
      - JWT_REFRESH_SECRET=dev-refresh-secret-change-in-production-32-chars-minimum
      - JWT_ACCESS_EXPIRY=15m
      - JWT_REFRESH_EXPIRY=7d
      - REDIS_URL=redis://redis:6379
      - DB_HOST=postgres
      - DB_PORT=5432
      - DB_USERNAME=postgres
      - DB_PASSWORD=postgres
      - DB_DATABASE=auth_service
      - INTERNAL_API_KEY=dev-internal-key-change-in-production
    depends_on:
      - postgres
      - redis
    volumes:
      - ./agents/auth-service/src:/app/src

volumes:
  postgres_data:
  redis_data:
```

Start services:

```bash
docker-compose up -d
```

Check logs:

```bash
docker-compose logs -f auth-service
```

Access:
- Service: http://localhost:3000
- Swagger: http://localhost:3000/api/docs

## Option 2: Local Development

### 1. Start Dependencies

**PostgreSQL:**
```bash
docker run -d --name postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=auth_service \
  -p 5432:5432 \
  postgres:15-alpine
```

**Redis:**
```bash
docker run -d --name redis \
  -p 6379:6379 \
  redis:7-alpine
```

### 2. Configure Environment

```bash
cd agents/auth-service
cp .env.example .env
```

Edit `.env`:
```env
JWT_SECRET=your-dev-secret-at-least-32-characters-long
JWT_REFRESH_SECRET=your-dev-refresh-secret-at-least-32-characters-long
REDIS_URL=redis://localhost:6379
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=auth_service
INTERNAL_API_KEY=dev-internal-key
```

### 3. Install & Run

```bash
# Install dependencies
npm install

# Start in dev mode (with hot reload)
npm run start:dev
```

Service starts at: http://localhost:3000

## Test the Service

### 1. Health Check

```bash
curl http://localhost:3000/health
```

### 2. View API Docs

Open http://localhost:3000/api/docs in your browser

### 3. Register a User

```bash
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test123!@#",
    "username": "testuser"
  }'
```

### 4. Login

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "Test123!@#"
  }'
```

Save the `accessToken` from response.

### 5. Get Profile (Protected)

```bash
curl http://localhost:3000/api/v1/auth/me \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### 6. Test Internal Endpoint

```bash
curl -X POST http://localhost:3000/api/v1/internal/tokens/introspect \
  -H "X-Internal-Api-Key: dev-internal-key" \
  -H "Content-Type: application/json" \
  -d '{
    "token": "YOUR_ACCESS_TOKEN"
  }'
```

## Test MFA

### 1. Enroll in MFA

```bash
curl -X POST http://localhost:3000/api/v1/auth/mfa/enroll \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

Response includes:
- QR code (data URL)
- Secret (for manual entry)
- Recovery codes

### 2. Scan QR Code

Use Google Authenticator or Authy app to scan the QR code.

### 3. Verify Code

```bash
curl -X POST http://localhost:3000/api/v1/auth/mfa/verify \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "code": "123456"
  }'
```

## Test Provider Authentication

### GSC Callback Simulation

```bash
# Set variables
OPERATOR_CODE="YOUR_OPERATOR_CODE"
SECRET_KEY="YOUR_SECRET_KEY"
ACTION="getbalance"
TIMESTAMP=$(date +%s)

# Generate signature (using bash/md5sum)
SIGNATURE=$(echo -n "${OPERATOR_CODE}${TIMESTAMP}${ACTION}${SECRET_KEY}" | md5sum | cut -d' ' -f1)

# Send callback
curl -X POST http://localhost:3000/api/v1/internal/providers/verify \
  -H "X-Internal-Api-Key: dev-internal-key" \
  -H "Content-Type: application/json" \
  -d '{
    "providerType": "gsc",
    "body": {
      "operator_code": "'"$OPERATOR_CODE"'",
      "request_time": '"$TIMESTAMP"',
      "action": "'"$ACTION"'",
      "sign": "'"$SIGNATURE"'"
    }
  }'
```

## Development Tips

### Hot Reload

When running `npm run start:dev`, changes to `.ts` files trigger automatic rebuild.

### Debug Mode

```bash
npm run start:debug
```

Attach debugger at `chrome://inspect` or VS Code.

### Run Tests

```bash
# Unit tests
npm test

# Watch mode
npm run test:watch

# Coverage
npm run test:cov
```

### Database Migrations (Future)

```bash
# Generate migration
npm run typeorm migration:generate -- -n MigrationName

# Run migrations
npm run typeorm migration:run

# Revert migration
npm run typeorm migration:revert
```

## Common Issues

### Port 3000 Already in Use

Change PORT in `.env` or kill process:
```bash
# Linux/Mac
lsof -ti:3000 | xargs kill -9

# Windows
netstat -ano | findstr :3000
taskkill /PID <PID> /F
```

### Cannot Connect to PostgreSQL

Check container is running:
```bash
docker ps | grep postgres
```

Test connection:
```bash
psql -h localhost -U postgres -d auth_service
```

### Cannot Connect to Redis

Check container is running:
```bash
docker ps | grep redis
```

Test connection:
```bash
redis-cli ping
# Should return: PONG
```

### JWT Secret Too Short

Ensure secrets are at least 32 characters:
```bash
# Generate secure secrets
openssl rand -base64 32
```

## Next Steps

1. ✅ Service running locally
2. ✅ Basic auth flows tested
3. → Read [README.md](agents/auth-service/README.md) for full API docs
4. → Review [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) for migration strategy
5. → Check [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) for K8s deployment

## Need Help?

- Check logs: `docker-compose logs -f auth-service`
- Check Swagger docs: http://localhost:3000/api/docs
- Review source code in `agents/auth-service/src/`

Happy coding! 🚀
