# Comprehensive Frontend-Kong-Backend Route Analysis

## Executive Summary

**Critical Issues Found**: Multiple services have route mismatches that will cause 404 errors in production.

**Services Analyzed**:
- ✅ white-label-engine (FIXED - 5 routes added in previous session)
- ❌ auth-service (CRITICAL - wrong path pattern in frontend)
- ❌ money-matrix (CRITICAL - 4 missing route categories)
- ❌ partner-matrix (HIGH - fraud routes missing)
- ❌ analytics-platform (CRITICAL - NO Kong service configured)

**Total Issues**: 6 categories of route mismatches affecting 25+ endpoints

---

## 1. Auth-Service Route Mismatches ❌ CRITICAL

### Backend Routes (auth-service/src/modules/admin/admin.controller.ts)
```typescript
@Controller('auth/admin')  // Creates /api/v1/auth/admin/* routes
export class AdminController {
  @Post('users')                        // → /api/v1/auth/admin/users
  @Get('users')                         // → /api/v1/auth/admin/users
  @Get('users/:id')                     // → /api/v1/auth/admin/users/:id
  @Put('users/:id')                     // → /api/v1/auth/admin/users/:id
  @Patch('users/:id')                   // → /api/v1/auth/admin/users/:id
  @Post('users/:id/reset-password')    // → /api/v1/auth/admin/users/:id/reset-password
  @Delete('users/:id')                  // → /api/v1/auth/admin/users/:id
}
```

### Kong Routes (infrastructure/helm/kong-gateway/values.yaml)
```yaml
- name: admin-auth-api
  service: auth-service
  paths:
    - /api/v1/auth/admin/.*
  methods:
    - GET
    - POST
    - PUT
    - DELETE
  strip_path: false
```

### Frontend API Calls (WRONG PATTERN) ❌
```typescript
// Line ~1650-1680 in apiClient.ts
async getAdminUsers() {
  const { data } = await this.client.get('/auth/api/v1/admin/users');  // ❌ WRONG
  return data;
}

async createAdminUser(userData: any) {
  const { data } = await this.client.post('/auth/api/v1/admin/users', userData);  // ❌ WRONG
  return data;
}

async updateAdminUser(userId: string, userData: any) {
  const { data } = await this.client.put(`/auth/api/v1/admin/users/${userId}`, userData);  // ❌ WRONG
  return data;
}

async deleteAdminUser(userId: string) {
  const { data } = await this.client.delete(`/auth/api/v1/admin/users/${userId}`);  // ❌ WRONG
  return data;
}
```

### Issue Analysis
**Problem**: Frontend path pattern is `/auth/api/v1/admin/users` but should be `/api/v1/auth/admin/users`

**Root Cause**: Path segments are in wrong order - frontend has `/auth/api/v1/admin` when it should be `/api/v1/auth/admin`

**Kong Route**: Existing route `admin-auth-api` matches `/api/v1/auth/admin/.*` which is correct

**Fix Required**: Update frontend paths from `/auth/api/v1/admin/*` to `/api/v1/auth/admin/*`

---

## 2. Money-Matrix Route Mismatches ❌ CRITICAL

### 2.1 Disputes Module

#### Backend Routes (money-matrix/src/modules/disputes/controllers/dispute.controller.ts)
```typescript
@Controller('disputes')  // Creates /api/v1/disputes/* routes
export class DisputeController {
  @Post()                              // → /api/v1/disputes
  @Get()                               // → /api/v1/disputes
  @Get('stats')                        // → /api/v1/disputes/stats
  @Get('sla-metrics')                  // → /api/v1/disputes/sla-metrics
  @Get(':id')                          // → /api/v1/disputes/:id
  @Get('reference/:reference')         // → /api/v1/disputes/reference/:reference
  @Put(':id/status')                   // → /api/v1/disputes/:id/status
  @Post(':id/assign')                  // → /api/v1/disputes/:id/assign
  @Post(':id/escalate')                // → /api/v1/disputes/:id/escalate
  @Post(':id/resolve')                 // → /api/v1/disputes/:id/resolve
  @Post(':id/close')                   // → /api/v1/disputes/:id/close
  @Post(':id/evidence')                // → /api/v1/disputes/:id/evidence
  @Get(':id/evidence')                 // → /api/v1/disputes/:id/evidence
  @Post(':id/comments')                // → /api/v1/disputes/:id/comments
  @Get(':id/comments')                 // → /api/v1/disputes/:id/comments
}
```

#### Kong Routes
```yaml
# NO ROUTE EXISTS FOR DISPUTES ❌
```

#### Frontend API Calls
```typescript
// Line ~1750 in apiClient.ts
async getDisputes(filters?: any) {
  const { data } = await this.client.get('/money/api/v1/disputes', { params: filters });
  return data;
}

async getDisputeById(disputeId: string) {
  const { data } = await this.client.get(`/money/api/v1/disputes/${disputeId}`);
  return data;
}

async updateDisputeStatus(disputeId: string, status: string) {
  const { data } = await this.client.put(`/money/api/v1/disputes/${disputeId}/status`, { status });
  return data;
}

async resolveDispute(disputeId: string, resolution: any) {
  const { data } = await this.client.post(`/money/api/v1/disputes/${disputeId}/resolve`, resolution);
  return data;
}
```

### 2.2 Provider Health Module

#### Backend Routes (money-matrix/src/modules/provider-health/controllers/provider-health.controller.ts)
```typescript
@Controller('provider-health')  // Creates /api/v1/provider-health/* routes
export class ProviderHealthController {
  @Get('dashboard')                               // → /api/v1/provider-health/dashboard
  @Get('providers')                               // → /api/v1/provider-health/providers
  @Get('providers/:providerId')                   // → /api/v1/provider-health/providers/:providerId
  @Get('providers/:providerId/metrics')           // → /api/v1/provider-health/providers/:providerId/metrics
  @Get('circuit-breakers')                        // → /api/v1/provider-health/circuit-breakers
  @Get('circuit-breakers/:providerId')            // → /api/v1/provider-health/circuit-breakers/:providerId
  @Get('alerts')                                  // → /api/v1/provider-health/alerts
  @Get('alerts/stats')                            // → /api/v1/provider-health/alerts/stats
}
```

#### Kong Routes
```yaml
# NO ROUTE EXISTS FOR PROVIDER-HEALTH ❌
```

#### Frontend API Calls
```typescript
// Line ~1800 in apiClient.ts
async getProviderHealthDashboard() {
  const { data } = await this.client.get('/money/api/v1/provider-health/dashboard');
  return data;
}

async getProviderHealthMetrics(providerId: string) {
  const { data } = await this.client.get(`/money/api/v1/provider-health/providers/${providerId}/metrics`);
  return data;
}

async getCircuitBreakers() {
  const { data } = await this.client.get('/money/api/v1/provider-health/circuit-breakers');
  return data;
}

async getProviderHealthAlerts() {
  const { data } = await this.client.get('/money/api/v1/provider-health/alerts');
  return data;
}
```

### 2.3 Approval Queue Module

#### Backend Routes (money-matrix/src/modules/withdrawal-approval/controllers/approval-queue.controller.ts)
```typescript
@Controller('approval-queue')  // Creates /api/v1/approval-queue/* routes
export class ApprovalQueueController {
  @Get()                           // → /api/v1/approval-queue
  @Get('stats')                    // → /api/v1/approval-queue/stats
  @Get('pending')                  // → /api/v1/approval-queue/pending
  @Get('overdue')                  // → /api/v1/approval-queue/overdue
  @Get('my-assignments')           // → /api/v1/approval-queue/my-assignments
  @Get('user/:userId')             // → /api/v1/approval-queue/user/:userId
  @Get(':id')                      // → /api/v1/approval-queue/:id
  @Post(':id/approve')             // → /api/v1/approval-queue/:id/approve
  @Post(':id/reject')              // → /api/v1/approval-queue/:id/reject
  @Post(':id/escalate')            // → /api/v1/approval-queue/:id/escalate
}
```

#### Kong Routes
```yaml
# NO ROUTE EXISTS FOR APPROVAL-QUEUE ❌
```

#### Frontend API Calls
```typescript
// Line ~1850 in apiClient.ts
async getApprovalQueue(filters?: any) {
  const { data } = await this.client.get('/money/api/v1/approval-queue', { params: filters });
  return data;
}

async approveWithdrawal(queueId: string, approvalData: any) {
  const { data } = await this.client.post(`/money/api/v1/approval-queue/${queueId}/approve`, approvalData);
  return data;
}

async rejectWithdrawal(queueId: string, rejectionData: any) {
  const { data } = await this.client.post(`/money/api/v1/approval-queue/${queueId}/reject`, rejectionData);
  return data;
}

async getApprovalStats() {
  const { data } = await this.client.get('/money/api/v1/approval-queue/stats');
  return data;
}
```

### 2.4 Approval Rules Module

#### Backend Routes (money-matrix/src/modules/withdrawal-approval/controllers/approval-rules.controller.ts)
```typescript
@Controller('approval-rules')  // Creates /api/v1/approval-rules/* routes
export class ApprovalRulesController {
  @Get()                          // → /api/v1/approval-rules
  @Get(':id')                     // → /api/v1/approval-rules/:id
  @Post()                         // → /api/v1/approval-rules
  @Put(':id')                     // → /api/v1/approval-rules/:id
  @Delete(':id')                  // → /api/v1/approval-rules/:id
  @Post(':id/toggle')             // → /api/v1/approval-rules/:id/toggle
  @Post(':id/duplicate')          // → /api/v1/approval-rules/:id/duplicate
  @Post('seed-defaults')          // → /api/v1/approval-rules/seed-defaults
  @Post('reorder')                // → /api/v1/approval-rules/reorder
}
```

#### Kong Routes
```yaml
# NO ROUTE EXISTS FOR APPROVAL-RULES ❌
```

#### Frontend API Calls
```typescript
// Line ~1900 in apiClient.ts
async getApprovalRules() {
  const { data } = await this.client.get('/money/api/v1/approval-rules');
  return data;
}

async createApprovalRule(ruleData: any) {
  const { data } = await this.client.post('/money/api/v1/approval-rules', ruleData);
  return data;
}

async updateApprovalRule(ruleId: string, ruleData: any) {
  const { data } = await this.client.put(`/money/api/v1/approval-rules/${ruleId}`, ruleData);
  return data;
}

async deleteApprovalRule(ruleId: string) {
  const { data } = await this.client.delete(`/money/api/v1/approval-rules/${ruleId}`);
  return data;
}
```

---

## 3. Partner-Matrix Route Mismatches ❌ HIGH

### Backend Routes (partner-matrix/src/modules/fraud/fraud.controller.ts)
```typescript
@Controller('fraud')  // Creates /api/v1/fraud/* routes
export class FraudController {
  @Get('alerts')                    // → /api/v1/fraud/alerts
  @Get('alerts/stats')              // → /api/v1/fraud/alerts/stats
  @Get('alerts/:id')                // → /api/v1/fraud/alerts/:id
  @Post('alerts')                   // → /api/v1/fraud/alerts
  @Put('alerts/:id/status')         // → /api/v1/fraud/alerts/:id/status
  @Post('verify')                   // → /api/v1/fraud/verify
  @Get('logs')                      // → /api/v1/fraud/logs
}
```

### Kong Routes
```yaml
- name: affiliate-fraud
  service: partner-matrix
  paths:
    - /partner/fraud/.*
  methods:
    - GET
    - POST
    - PUT
  strip_path: false
```

### Frontend API Calls
```typescript
// These endpoints exist but Kong route only handles /partner/fraud/.*
// Frontend likely calls /partner/fraud/* which needs verification
```

### Issue Analysis
**Problem**: Kong route exists but only for `/partner/fraud/.*` path - need to verify if this works or needs admin prefix

**Backend Service**: partner-matrix at `http://partner-matrix-nexusgames-service.applications.svc.cluster.local:3000`

**Fix Required**: Verify Kong route works or add admin-specific fraud route

---

## 4. Analytics Platform Route Mismatches ❌ CRITICAL

### Backend Routes (analytics-platform/src/modules/analytics/analytics.controller.ts)
```typescript
@Controller('analytics')  // Creates /api/v1/analytics/* routes
export class AnalyticsController {
  @Get('revenue')         // → /api/v1/analytics/revenue
  @Get('players')         // → /api/v1/analytics/players
  @Get('games')           // → /api/v1/analytics/games
  @Get('bonuses')         // → /api/v1/analytics/bonuses
}
```

### Kong Services
```yaml
# NO ANALYTICS SERVICE CONFIGURED IN KONG ❌
# Need to add:
# - name: analytics-platform
#   url: http://analytics-platform-nexusgames-service.applications.svc.cluster.local:3000
```

### Kong Routes
```yaml
# NO ROUTES EXIST FOR ANALYTICS ❌
```

### Frontend API Calls
```typescript
// Line ~1950 in apiClient.ts
async getRevenueAnalytics(params: any) {
  const { data } = await this.client.get('/analytics/api/v1/revenue', { params });
  return data;
}

async getPlayerAnalytics(params: any) {
  const { data } = await this.client.get('/analytics/api/v1/players', { params });
  return data;
}

async getGameAnalytics(params: any) {
  const { data } = await this.client.get('/analytics/api/v1/games', { params });
  return data;
}

async getBonusAnalytics(params: any) {
  const { data } = await this.client.get('/analytics/api/v1/bonuses', { params });
  return data;
}
```

### Issue Analysis
**Problem**: Analytics service is NOT configured in Kong at all - neither service nor routes exist

**Root Cause**: Analytics is a separate service that was never added to Kong configuration

**Fix Required**:
1. Add analytics-platform service to Kong services list
2. Add Kong route for `/analytics/api/v1/*` paths

---

## Summary of Issues

| Service | Issue Type | Severity | Affected Endpoints | Fix Complexity |
|---------|-----------|----------|-------------------|----------------|
| white-label-engine | ✅ FIXED | - | 45+ | DONE ✅ |
| auth-service | Wrong Path Pattern | CRITICAL | 4 | Low (frontend fix) |
| money-matrix disputes | Missing Kong Route | CRITICAL | 15+ | Medium (add route) |
| money-matrix provider-health | Missing Kong Route | CRITICAL | 8+ | Medium (add route) |
| money-matrix approval-queue | Missing Kong Route | CRITICAL | 10+ | Medium (add route) |
| money-matrix approval-rules | Missing Kong Route | CRITICAL | 9+ | Medium (add route) |
| partner-matrix fraud | Needs Verification | HIGH | 7+ | Low (verify/add) |
| analytics-platform | No Service/Routes | CRITICAL | 4 | High (service + routes) |

**Total Broken Endpoints**: 57+ endpoints will return 404 errors

---

## Recommended Fix Plan

### Phase 1: Frontend Path Corrections (CRITICAL - Quick Win)
**File**: `G:\nexdev\NexusGamesFrontend\nexus-admin-portal\src\services\apiClient.ts`

Update auth-service paths:
```typescript
// BEFORE:
'/auth/api/v1/admin/users'

// AFTER:
'/api/v1/auth/admin/users'
```

**Estimated Time**: 5 minutes
**Risk**: Low
**Impact**: Fixes 4 broken endpoints immediately

### Phase 2: Add Missing Kong Routes (CRITICAL)
**File**: `infrastructure/helm/kong-gateway/values.yaml`

Add 4 new routes for money-matrix modules:

```yaml
# After line 220 (after admin-withdrawals route)

# Money Matrix - Disputes
- name: admin-disputes
  service: money-matrix
  paths:
    - /money/api/v1/disputes(.*)
  methods:
    - GET
    - POST
    - PUT
    - DELETE
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /api/v1/disputes$(uri_captures[1])

# Money Matrix - Provider Health
- name: admin-provider-health
  service: money-matrix
  paths:
    - /money/api/v1/provider-health(.*)
  methods:
    - GET
    - POST
    - PUT
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /api/v1/provider-health$(uri_captures[1])

# Money Matrix - Approval Queue
- name: admin-approval-queue
  service: money-matrix
  paths:
    - /money/api/v1/approval-queue(.*)
  methods:
    - GET
    - POST
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /api/v1/approval-queue$(uri_captures[1])

# Money Matrix - Approval Rules
- name: admin-approval-rules
  service: money-matrix
  paths:
    - /money/api/v1/approval-rules(.*)
  methods:
    - GET
    - POST
    - PUT
    - DELETE
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /api/v1/approval-rules$(uri_captures[1])
```

**Estimated Time**: 10 minutes
**Risk**: Low (same pattern as existing routes)
**Impact**: Fixes 42+ money-matrix endpoints

### Phase 3: Configure Analytics Service (CRITICAL)
**File**: `infrastructure/helm/kong-gateway/values.yaml`

Add analytics service and route:

```yaml
# Add to services section (after notification-gateway, line ~90)
- name: analytics-platform
  url: http://analytics-platform-nexusgames-service.applications.svc.cluster.local:3000
  retries: 3
  connect_timeout: 5000
  read_timeout: 30000
  write_timeout: 30000

# Add to routes section (after admin-campaigns, line ~410)
- name: admin-analytics
  service: analytics-platform
  paths:
    - /analytics/api/v1/(.*)
  methods:
    - GET
  strip_path: false
  plugins:
    - name: request-transformer
      config:
        replace:
          uri: /api/v1/analytics/$(uri_captures[1])
```

**Estimated Time**: 10 minutes
**Risk**: Medium (new service, verify deployment exists)
**Impact**: Fixes 4 analytics endpoints

### Phase 4: Verify Partner-Matrix Fraud Route (LOW PRIORITY)
Verify existing `/partner/fraud/.*` route works correctly for admin access.

**Estimated Time**: 5 minutes
**Risk**: Very Low
**Impact**: Confirm 7+ fraud endpoints work

---

## Testing Checklist

After deploying fixes, test these endpoints:

### Auth Service
- [ ] GET `/api/v1/auth/admin/users`
- [ ] POST `/api/v1/auth/admin/users`
- [ ] PUT `/api/v1/auth/admin/users/:id`
- [ ] DELETE `/api/v1/auth/admin/users/:id`

### Money Matrix - Disputes
- [ ] GET `/money/api/v1/disputes`
- [ ] GET `/money/api/v1/disputes/:id`
- [ ] PUT `/money/api/v1/disputes/:id/status`
- [ ] POST `/money/api/v1/disputes/:id/resolve`

### Money Matrix - Provider Health
- [ ] GET `/money/api/v1/provider-health/dashboard`
- [ ] GET `/money/api/v1/provider-health/providers/:id/metrics`
- [ ] GET `/money/api/v1/provider-health/circuit-breakers`
- [ ] GET `/money/api/v1/provider-health/alerts`

### Money Matrix - Approval Queue
- [ ] GET `/money/api/v1/approval-queue`
- [ ] GET `/money/api/v1/approval-queue/stats`
- [ ] POST `/money/api/v1/approval-queue/:id/approve`
- [ ] POST `/money/api/v1/approval-queue/:id/reject`

### Money Matrix - Approval Rules
- [ ] GET `/money/api/v1/approval-rules`
- [ ] POST `/money/api/v1/approval-rules`
- [ ] PUT `/money/api/v1/approval-rules/:id`
- [ ] DELETE `/money/api/v1/approval-rules/:id`

### Analytics
- [ ] GET `/analytics/api/v1/revenue`
- [ ] GET `/analytics/api/v1/players`
- [ ] GET `/analytics/api/v1/games`
- [ ] GET `/analytics/api/v1/bonuses`

---

## Implementation Order

1. ✅ **COMPLETED**: White-label-engine routes (5 routes added)
2. **NEXT**: Frontend auth-service path corrections (5 min)
3. **THEN**: Money-matrix Kong routes (10 min)
4. **THEN**: Analytics service + routes (10 min)
5. **FINALLY**: Test all endpoints and verify (30 min)

**Total Estimated Time**: ~55 minutes to fix all issues
