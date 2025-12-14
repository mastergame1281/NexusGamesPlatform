# NexusGames Platform - MCP Server Prompt Guide

## Overview

Optimized prompts for NexusGames multi-tenant gaming platform with Docker MCP gateway.

---

## MCP Configuration

**Active Server:** `MCP_DOCKER` (Docker MCP Gateway)

All MCP operations route through Docker gateway. Ensure Docker is running before MCP calls.

---

## Repository Management (Azure DevOps)

### Branch Structure
- **Main branch:** `dev`
- **Feature branches:** `feature/*`, `fix/*`, `hotfix/*`
- **Remote:** `origin` → Azure DevOps

### PR Creation
```bash
az repos pr create \
  --title "feat(auth): centralize admin authentication" \
  --source-branch feature/centralized-admin-auth \
  --target-branch dev \
  --description "Route all admin auth through auth-service"
```

### Code Search
```bash
# Search tenantId implementation
grep -r "tenantId" agents/*/src --include="*.ts"

# Find JWT-related code
find agents/gammatrix-core/src -name "*.ts" -exec grep -l "jwt\|JWT" {} \;
```

---

## Service Architecture (15 Services)

| Service | Purpose |
|---------|---------|
| **auth-service** | Identity, JWT, RBAC |
| **gammatrix-core** | Players, betting, sessions |
| **bonus-engine** | Bonuses, campaigns, gamification |
| **money-matrix** | Payments, wallets, withdrawals |
| **partner-matrix** | Affiliates, commissions |
| **white-label-engine** | Tenants, themes, domains |
| **casino-engine** | Casino games integration |
| **api-gateway** | Kong routing, rate limiting |
| **analytics-platform** | Reporting, metrics |
| **notification-gateway** | Email, SMS, push |
| **compliance-engine** | KYC, AML, regulations |
| **data-hub** | Data aggregation |
| **odds-matrix** | Sports betting odds |

---

## Database (Single PostgreSQL Instance)

### Table Names (TypeORM Entities)
```sql
-- Auth Service
users, admin_roles

-- Gammatrix Core
players, admins, wallets, transactions, sessions,
bets, game_rounds, referrals, kyc_documents, audit_logs

-- Bonus Engine
bonus_templates, bonuses, player_bonuses, campaigns,
achievements, leaderboards, loyalty_tiers, wagering_transactions

-- Money Matrix
withdrawal_approvals, approval_rules

-- White Label Engine
tenants, tenant_configs, tenant_themes, tenant_domains,
tenant_webhooks, tenant_assets, subscriptions, invoices
```

### Tenant Isolation Queries
```sql
-- Players per tenant
SELECT tenant_id, COUNT(*) as count
FROM players GROUP BY tenant_id;

-- Cross-tenant leak detection
SELECT t.id, t.user_id, t.tenant_id as tx_tenant, p.tenant_id as player_tenant
FROM transactions t
JOIN players p ON t.user_id = p.id
WHERE t.tenant_id != p.tenant_id;
```

---

## Kubernetes Operations

### Pod Management
```bash
# All NexusGames pods
kubectl get pods -n applications

# Service logs
kubectl logs -n applications -l app=auth-service --since=15m

# Debug connectivity
kubectl exec -it -n applications deploy/gammatrix-core -- \
  curl -s http://auth-service:3000/health
```

### Deployment
```bash
# Update image
kubectl set image deployment/auth-service -n applications \
  auth-service=nexusgamesstaging.azurecr.io/auth-service:latest

# Monitor rollout
kubectl rollout status deployment/auth-service -n applications

# Rollback if needed
kubectl rollout undo deployment/auth-service -n applications
```

---

## Testing Endpoints

### Auth Flow
```bash
# Player login
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -H "X-Tenant-Id: default" \
  -d '{"email":"player@test.com","password":"test123"}'

# Admin login
curl -X POST http://localhost:3000/api/v1/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@nexusgames.com","password":"admin123","tenantId":"default"}'
```

### Tenant-Scoped API Calls
```bash
TOKEN="<jwt_token>"
curl -X GET http://localhost:3001/api/v1/players \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Tenant-Id: default"
```

---

## Multi-Tenant Patterns

### JWT Payload Structure
```typescript
{
  sub: string;        // User ID
  email: string;
  type: 'player' | 'admin' | 'AFFILIATE';
  tenantId: string;
  roles?: string[];   // For admins
  code?: string;      // For affiliates
}
```

### Guard Implementation
```typescript
// TenantGuard - verify tenant access
@Injectable()
export class TenantGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const headerTenantId = request.headers['x-tenant-id'];

    if (user.roles?.includes('super_admin')) return true;
    return user.tenantId === headerTenantId;
  }
}
```

---

## Common Workflows

### Feature Development
```bash
# 1. Create branch
git checkout -b feature/new-feature dev

# 2. Develop & test locally
npm run dev:auth-service

# 3. Build & verify
npm run build && npm run test

# 4. Push & create PR
git push -u origin feature/new-feature
az repos pr create --source-branch feature/new-feature --target-branch dev
```

### Debug Production Issue
```bash
# 1. Check pod status
kubectl get pods -n applications

# 2. Get recent logs
kubectl logs -n applications -l app=auth-service --since=30m | grep -i error

# 3. Exec into pod
kubectl exec -it -n applications deploy/auth-service -- sh

# 4. Check DB directly
kubectl run psql-temp --rm -i --restart=Never --image=postgres:15 -n applications -- \
  psql "$DATABASE_URL" -c "SELECT * FROM users WHERE email='debug@test.com';"
```

---

*NexusGames Platform - 15 Microservices | Azure DevOps | Azure AKS*
