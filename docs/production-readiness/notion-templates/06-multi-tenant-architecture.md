# 👥 Multi-Tenant Architecture

**Owner:** Engineering Team + Security
**Status:** 🔴 Not Started
**Priority:** P0 (Blocker)
**Target Date:** ________
**Last Updated:** 2025-12-28

---

## 📋 Overview

Multi-tenant architecture validation and tenant isolation strategy for NexusGamesPlatform.

**Critical:** Data leakage between tenants would be catastrophic (legal, financial, reputational).

---

## 🏗️ Multi-Tenancy Model

**Architecture:** Shared Database, Shared Application (Most cost-effective)

```
Multiple Tenants → Shared Services → Single PostgreSQL Database
├── Tenant A (Casino Royale)
├── Tenant B (Lucky Ace)
└── Tenant C (Jackpot Palace)
```

**Isolation Level:**
- **Application:** Tenant ID filtering in all queries
- **Database:** Row-Level Security (RLS) as safety net
- **Infrastructure:** Shared (cost optimization)

---

## 🔒 Tenant Isolation Strategy

### 1. Application-Level Isolation

**Primary Defense:** Every database query includes `WHERE tenantId = ?`

**Code Pattern:**

```typescript
// ❌ WRONG - No tenant filtering
async findAll() {
  return this.paymentRepo.find();
}

// ✅ CORRECT - Tenant filtering
async findAll(tenantId: string) {
  return this.paymentRepo.find({ where: { tenantId } });
}

// ✅ BEST - Use base repository with automatic filtering
@Injectable()
export class TenantAwareRepository<T> extends Repository<T> {
  async find(options: FindManyOptions<T>, tenantId: string) {
    return super.find({
      ...options,
      where: { ...options.where, tenantId }
    });
  }
}
```

**Middleware:** Extract tenantId from JWT

```typescript
// tenant.middleware.ts
export function tenantMiddleware(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  const decoded = jwt.verify(token, process.env.JWT_SECRET);

  // Add tenantId to request
  req.tenantId = decoded.tenantId;

  // Validate tenant exists and is active
  if (!req.tenantId) {
    return res.status(403).json({ error: 'No tenant context' });
  }

  next();
}
```

---

### 2. Database-Level Isolation (Safety Net)

**PostgreSQL Row-Level Security (RLS):**

```sql
-- Enable RLS on tenant-specific tables
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
ALTER TABLE bonuses ENABLE ROW LEVEL SECURITY;

-- Create policy: Users can only see their tenant's data
CREATE POLICY tenant_isolation_policy ON payments
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

CREATE POLICY tenant_isolation_policy ON wallets
  FOR ALL
  USING (tenant_id = current_setting('app.current_tenant_id')::uuid);

-- Set tenant context at connection level
-- Application sets this when acquiring connection
SET app.current_tenant_id = '<tenant-uuid>';
```

**TypeORM Implementation:**

```typescript
// Set tenant context for connection
async setTenantContext(tenantId: string) {
  await this.dataSource.query(
    `SET app.current_tenant_id = $1`,
    [tenantId]
  );
}

// Use in request handler
async handleRequest(req: Request) {
  await this.setTenantContext(req.tenantId);
  // Now all queries respect RLS
  const payments = await this.paymentRepo.find(); // Only tenant's data
}
```

---

### 3. API-Level Isolation

**Kong Rate Limiting Per Tenant:**

```yaml
# Kong plugin configuration
plugins:
  - name: rate-limiting
    config:
      minute: 1000  # 1000 requests per minute per tenant
      policy: local
      limit_by: header  # Use tenant ID from header
      header_name: X-Tenant-ID
```

**Tenant Header Validation:**

```typescript
// Validate tenant ID matches JWT
if (req.headers['x-tenant-id'] !== req.user.tenantId) {
  throw new ForbiddenException('Tenant ID mismatch');
}
```

---

## 🧪 Tenant Isolation Testing

### Automated Tests

**Test Suite:** `tenant-isolation.spec.ts`

```typescript
describe('Tenant Isolation', () => {
  let tenant1Token: string;
  let tenant2Token: string;

  beforeAll(async () => {
    // Create 2 test tenants
    tenant1Token = await createTenant('tenant-1');
    tenant2Token = await createTenant('tenant-2');
  });

  it('should not allow cross-tenant data access', async () => {
    // Tenant 1 creates payment
    const payment1 = await createPayment(tenant1Token, {
      amount: 100,
      currency: 'USD'
    });

    // Tenant 2 tries to access Tenant 1's payment
    const response = await request(app)
      .get(`/money/api/v1/payments/${payment1.id}`)
      .set('Authorization', `Bearer ${tenant2Token}`);

    expect(response.status).toBe(404); // Not 403! Don't leak existence
  });

  it('should not return cross-tenant data in list queries', async () => {
    // Tenant 1 creates payment
    await createPayment(tenant1Token, { amount: 100 });

    // Tenant 2 lists payments
    const response = await request(app)
      .get('/money/api/v1/payments')
      .set('Authorization', `Bearer ${tenant2Token}`);

    expect(response.status).toBe(200);
    expect(response.body.length).toBe(0); // Should see none
  });

  it('should enforce tenant isolation in database queries', async () => {
    // Direct database query simulation
    const payments = await paymentRepo.find({
      where: { tenantId: 'tenant-1' }
    });

    // Verify all results belong to correct tenant
    payments.forEach(p => {
      expect(p.tenantId).toBe('tenant-1');
    });
  });
});
```

---

### Manual Testing Checklist

**Test Scenarios:**

- [ ] Create data as Tenant A, try to access as Tenant B (should fail)
- [ ] List queries return only tenant's data (not global)
- [ ] Update operations verify tenant ownership
- [ ] Delete operations verify tenant ownership
- [ ] Joins across tables respect tenant boundaries
- [ ] Aggregation queries (SUM, COUNT) are tenant-scoped
- [ ] Search queries don't leak cross-tenant results
- [ ] Error messages don't leak tenant existence (404 not 403)

---

## 🗄️ Database Schema Design

### Tenant-Scoped Tables

**Pattern:** Add `tenant_id` to all multi-tenant tables

```sql
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,  -- Critical field
  amount DECIMAL(10,2) NOT NULL,
  currency VARCHAR(3) NOT NULL,
  status VARCHAR(20) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),

  -- Foreign key to tenants table
  CONSTRAINT fk_tenant
    FOREIGN KEY (tenant_id)
    REFERENCES tenants(id)
    ON DELETE CASCADE  -- Delete data when tenant deleted
);

-- Index for performance
CREATE INDEX idx_payments_tenant_id ON payments(tenant_id);

-- Composite indexes for common queries
CREATE INDEX idx_payments_tenant_status ON payments(tenant_id, status);
CREATE INDEX idx_payments_tenant_created ON payments(tenant_id, created_at);
```

---

### Tenant-Agnostic Tables

**Global Tables (No tenant_id):**
- `tenants` (master tenant list)
- `payment_providers` (shared provider catalog)
- `games` (shared game catalog)
- `system_config` (platform-wide settings)

**Example:**

```sql
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  status VARCHAR(20) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE payment_providers (
  id UUID PRIMARY KEY,
  code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  -- No tenant_id - shared across all tenants
);

-- Junction table with tenant_id
CREATE TABLE tenant_payment_providers (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  provider_id UUID NOT NULL,
  credentials JSONB,  -- Encrypted per-tenant credentials
  status VARCHAR(20),

  CONSTRAINT fk_tenant
    FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  CONSTRAINT fk_provider
    FOREIGN KEY (provider_id) REFERENCES payment_providers(id),

  UNIQUE(tenant_id, provider_id)
);
```

---

## 👤 Tenant Onboarding

### Onboarding Process

**Steps:**

1. **Tenant Creation** (Admin API)
   ```bash
   POST /admin/api/v1/tenants
   {
     "code": "casino-royale",
     "name": "Casino Royale",
     "domain": "casino-royale.com",
     "adminEmail": "admin@casino-royale.com"
   }
   ```

2. **Create Admin User**
   ```sql
   INSERT INTO users (tenant_id, email, role, password_hash)
   VALUES (
     '<tenant-id>',
     'admin@casino-royale.com',
     'tenant_admin',
     '<bcrypt-hash>'
   );
   ```

3. **Configure Payment Providers**
   ```bash
   POST /money/api/v1/tenant-providers/{providerId}/enable
   {
     "credentials": {
       "accessKey": "...",
       "publicKey": "..."
     }
   }
   ```

4. **Configure White-Label Settings**
   ```bash
   POST /whitelabel/api/v1/tenants/{tenantId}/config
   {
     "brandName": "Casino Royale",
     "primaryColor": "#007bff",
     "logo": "https://cdn.../logo.png"
   }
   ```

5. **Enable Game Catalog**
   ```bash
   POST /game/api/v1/tenants/{tenantId}/games
   {
     "gameIds": ["game-1", "game-2", "game-3"]
   }
   ```

---

### Onboarding Checklist

**Per Tenant:**
- [ ] Tenant record created
- [ ] Admin user created
- [ ] Payment providers configured
- [ ] Game catalog enabled
- [ ] White-label branding configured
- [ ] DNS/domain configured (if custom domain)
- [ ] SSL certificate provisioned (if custom domain)
- [ ] Welcome email sent to admin
- [ ] Onboarding documentation provided

---

## 📊 Tenant Monitoring

### Per-Tenant Dashboards

**Grafana Dashboard Variables:**

```yaml
# Dashboard variable for tenant selection
variables:
  - name: tenant_id
    type: query
    query: 'label_values(tenant_id)'
    multi: false
```

**Tenant-Specific Metrics:**

```promql
# Active players per tenant
sum(active_player_sessions{tenant_id="$tenant_id"})

# Revenue per tenant
sum(increase(payment_amount_total{tenant_id="$tenant_id",status="completed"}[24h]))

# Error rate per tenant
rate(http_requests_total{tenant_id="$tenant_id",status=~"5.."}[5m])
```

---

### Tenant Health Scores

**Health Indicators:**

| Metric | Weight | Calculation |
|--------|--------|-------------|
| Uptime | 40% | Service availability for tenant |
| Error Rate | 30% | API error rate < 1% |
| Payment Success | 20% | Payment success rate > 98% |
| Latency | 10% | API latency p95 < 500ms |

**Health Score:**
```
Score = (Uptime × 0.4) + (1 - ErrorRate × 0.3) + (PaymentSuccess × 0.2) + (1 - LatencyPenalty × 0.1)
```

**Alert:** Health score < 80% → Notify tenant admin + platform team

---

## 💰 Tenant Billing & Metering

### Resource Tracking

**Metrics to Track Per Tenant:**

| Resource | Unit | Price |
|----------|------|-------|
| API Calls | Per 1000 calls | $0.50 |
| Active Players | Per player/month | $2.00 |
| Storage | Per GB/month | $0.10 |
| Payment Transactions | % of transaction value | 2.5% |
| Game Launches | Per 1000 launches | $1.00 |

**Implementation:**

```typescript
// Increment metering counter
await this.meterService.increment(tenantId, 'api_calls', 1);

// Bill at end of month
async generateMonthlyBill(tenantId: string, month: string) {
  const metrics = await this.meterService.getMetrics(tenantId, month);

  const bill = {
    tenantId,
    month,
    items: [
      {
        description: 'API Calls',
        quantity: metrics.api_calls,
        unitPrice: 0.0005, // $0.50 per 1000
        total: metrics.api_calls * 0.0005
      },
      {
        description: 'Active Players',
        quantity: metrics.active_players,
        unitPrice: 2.00,
        total: metrics.active_players * 2.00
      }
    ],
    total: calculateTotal()
  };

  return bill;
}
```

---

## 🚪 Tenant Offboarding

### Data Deletion Process

**GDPR Compliance:** Must delete tenant data within 30 days of request

**Deletion Steps:**

1. **Mark Tenant as Deleted**
   ```sql
   UPDATE tenants
   SET status = 'DELETED', deleted_at = NOW()
   WHERE id = '<tenant-id>';
   ```

2. **Soft Delete Data (30-day grace period)**
   ```sql
   -- Don't hard delete yet (in case of mistake)
   UPDATE payments SET deleted_at = NOW() WHERE tenant_id = '<tenant-id>';
   UPDATE wallets SET deleted_at = NOW() WHERE tenant_id = '<tenant-id>';
   UPDATE players SET deleted_at = NOW() WHERE tenant_id = '<tenant-id>';
   ```

3. **Export Data (if requested)**
   ```bash
   # Generate data export for tenant
   ./scripts/export-tenant-data.sh <tenant-id> > tenant-data.json
   ```

4. **Hard Delete After 30 Days**
   ```sql
   -- Run nightly job to purge old deleted tenants
   DELETE FROM payments WHERE deleted_at < NOW() - INTERVAL '30 days';
   DELETE FROM wallets WHERE deleted_at < NOW() - INTERVAL '30 days';
   DELETE FROM players WHERE deleted_at < NOW() - INTERVAL '30 days';
   DELETE FROM tenants WHERE status = 'DELETED' AND deleted_at < NOW() - INTERVAL '30 days';
   ```

---

## ✅ Tenant Isolation Checklist

**Code Review Checklist:**

Every new feature/endpoint must verify:

- [ ] All database queries include `WHERE tenantId = ?`
- [ ] JWT token includes `tenantId` claim
- [ ] Middleware extracts and validates `tenantId`
- [ ] Error messages don't leak cross-tenant info (use 404 not 403)
- [ ] Joins respect tenant boundaries
- [ ] Aggregations are tenant-scoped
- [ ] File uploads include tenant context
- [ ] Background jobs filter by tenant
- [ ] Webhooks verify tenant ownership
- [ ] Admin APIs require `super_admin` role for cross-tenant access

---

**Security Audit:**

- [ ] RLS policies enabled on all multi-tenant tables
- [ ] Automated tests cover cross-tenant access attempts
- [ ] Penetration testing includes tenant isolation
- [ ] Database indexes include `tenant_id`
- [ ] Monitoring tracks per-tenant metrics
- [ ] Tenant data export/import tested
- [ ] Tenant deletion process tested

---

**Approvals:**

- [ ] Engineering Lead: _________________ Date: _______
- [ ] Security Lead: _________________ Date: _______
- [ ] DBA: _________________ Date: _______
