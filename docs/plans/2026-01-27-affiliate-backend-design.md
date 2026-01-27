# Affiliate Backend API Implementation Design

**Date:** 2026-01-27
**Branch:** fix/affiliate-backend
**Scope:** Full implementation (~30 endpoints across P0-P3)

---

## Decisions Summary

| Decision | Choice |
|----------|--------|
| Database approach | Hybrid - extend schema for partner data, query other services for player/transaction data |
| Cross-service communication | Mixed - Kafka for aggregated metrics, HTTP for real-time queries |
| MFS integration | Storage + validation now, designed for future full integration |
| Report exports | Async with WebSocket/email notification |
| Commission analytics | Extend existing reporting module |

---

## 1. Architecture Overview

### Service Boundaries

- `partner-matrix` remains the primary service for affiliate management
- New data models: `MFSAccount`, `ExportJob`, `AffiliateLink`
- Extended models: `Commission` (add byType breakdown), `Affiliate` (add contact fields)

### Cross-Service Communication

```
┌─────────────────┐     Kafka (metrics)      ┌──────────────────┐
│  partner-matrix │◄─────────────────────────│   money-matrix   │
│                 │                          │   casino-engine  │
│  - Affiliates   │     HTTP (real-time)     │   auth-service   │
│  - Commissions  │◄────────────────────────►│                  │
│  - Marketing    │                          │                  │
│  - Payouts      │                          │                  │
└─────────────────┘                          └──────────────────┘
```

### Kafka Topics (subscribe)

- `player.registered` - Track registrations per affiliate
- `player.first-deposit` - FTD and deposit metrics
- `player.activity-summary` - Daily aggregated turnover, win/loss, bonus

### Internal HTTP Clients

- `MoneyMatrixClient` - Real-time balance, transaction queries
- `CasinoEngineClient` - Player betting history, game stats
- `AuthServiceClient` - Already exists for user validation

---

## 2. Database Schema Changes

### New Models

```prisma
model MFSAccount {
  id            String         @id @default(uuid())
  affiliateId   String
  affiliate     Affiliate      @relation(fields: [affiliateId], references: [id])
  provider      MFSProvider    // BKASH, NAGAD, ROCKET, UPAY
  accountNumber String         // Mobile number
  accountName   String
  accountType   MFSAccountType // PERSONAL, AGENT, MERCHANT
  isPrimary     Boolean        @default(false)
  status        AccountStatus  @default(ACTIVE)
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt
  tenantId      String

  @@unique([affiliateId, provider, accountNumber])
  @@index([tenantId, affiliateId])
}

model ExportJob {
  id           String       @id @default(uuid())
  affiliateId  String
  reportType   ReportType   // MEMBERS, PLAYER_PERFORMANCE, COMMISSIONS
  filters      Json         // Query params used
  format       ExportFormat // CSV, XLSX
  status       JobStatus    // PENDING, PROCESSING, COMPLETED, FAILED
  fileUrl      String?
  fileSize     Int?
  errorMessage String?
  createdAt    DateTime     @default(now())
  completedAt  DateTime?
  tenantId     String

  @@index([affiliateId, status])
}

model AffiliateLink {
  id          String      @id @default(uuid())
  affiliateId String
  affiliate   Affiliate   @relation(fields: [affiliateId], references: [id])
  domain      String
  keywords    String?
  landingPage LandingPage @default(MAIN)
  color       String      @default("#000000")
  currencies  String[]    // ["BDT", "USD"]
  shortCode   String      @unique
  clicks      Int         @default(0)
  conversions Int         @default(0)
  status      LinkStatus  @default(ACTIVE)
  createdAt   DateTime    @default(now())
  tenantId    String

  @@index([tenantId, affiliateId])
}
```

### Extended Affiliate Model

```prisma
// Add to existing Affiliate model
contactPhone  String?
contactEmail  String?
whatsApp      String?
viber         String?
```

### Enums

```prisma
enum MFSProvider {
  BKASH
  NAGAD
  ROCKET
  UPAY
}

enum MFSAccountType {
  PERSONAL
  AGENT
  MERCHANT
}

enum ReportType {
  MEMBERS
  PLAYER_PERFORMANCE
  DOWNLINE_PERFORMANCE
  REGISTRATIONS_FTDS
  COMMISSIONS
}

enum ExportFormat {
  CSV
  XLSX
}

enum JobStatus {
  PENDING
  PROCESSING
  COMPLETED
  FAILED
}

enum LandingPage {
  MAIN
  SIGN_UP
  PROMOTION
  SPORTS
  CASINO
  CARD
  FISHING
  SLOT
}

enum LinkStatus {
  ACTIVE
  INACTIVE
}
```

---

## 3. API Endpoints Organization

### Controller Structure

```
src/modules/
├── reporting/
│   ├── reports.controller.ts      # Member search, performance reports
│   ├── dashboard.controller.ts    # Dashboard metrics (existing)
│   ├── analytics.service.ts       # Extended with commission analytics
│   ├── export.service.ts          # NEW: Async export handling
│   └── export.processor.ts        # NEW: Bull queue processor
│
├── commission/
│   ├── commission.controller.ts   # Extended: list, summary endpoints
│   └── commission.service.ts      # Extended: byStatus, byType queries
│
├── affiliate/
│   ├── partners.controller.ts     # Extended: payment-methods, contact
│   ├── hierarchy.service.ts       # Extended: downline/upline tree
│   └── mfs-account.service.ts     # NEW: MFS CRUD + validation
│
├── marketing/
│   ├── marketing.controller.ts    # Extended: links CRUD
│   ├── affiliate-link.service.ts  # Extended: full CRUD
│   └── domain.service.ts          # NEW: Tenant domain config
│
└── payout/
    ├── payout.controller.ts       # Extended: status, history, request
    └── payout.service.ts          # Extended: payout workflows
```

### Route Mapping

| Priority | Method | Route | Controller |
|----------|--------|-------|------------|
| P0 | GET | `/partners/dashboard/:id/period-metrics` | DashboardController |
| P0 | GET | `/marketing/links/:id/available-domains` | MarketingController |
| P0 | GET | `/affiliates/:id/postback/config` | PostbackController |
| P1 | GET | `/reports/:id/members` | ReportsController |
| P1 | POST | `/reports/:id/members/export` | ReportsController |
| P1 | GET | `/commissions/summary/:id/:period` | CommissionController |
| P1 | GET | `/commissions` | CommissionController |
| P1 | GET | `/reports/:id/player-performance` | ReportsController |
| P1 | GET | `/reports/:id/downline-performance` | ReportsController |
| P1 | GET | `/reports/registrations-ftds/:id` | ReportsController |
| P1 | PATCH | `/auth/me/contact` | AuthController |
| P2 | GET | `/affiliates/:id/downline` | AffiliateController |
| P2 | GET | `/affiliates/:id/upline` | AffiliateController |
| P2 | GET | `/affiliates/:id/network-stats` | AffiliateController |
| P3 | GET | `/partners/:id/payment-methods` | PartnersController |
| P3 | POST | `/partners/:id/mfs-accounts` | PartnersController |
| P3 | DELETE | `/partners/:id/mfs-accounts/:accountId` | PartnersController |
| P3 | GET | `/partners/:id/links` | MarketingController |
| P3 | POST | `/partners/:id/links` | MarketingController |
| P3 | GET | `/partners/:id/payouts/status` | PayoutController |
| P3 | GET | `/partners/:id/payouts/history` | PayoutController |
| P3 | POST | `/payouts/request` | PayoutController |

---

## 4. Cross-Service Data Flow

### Kafka Consumers

```typescript
// src/modules/reporting/consumers/player-metrics.consumer.ts
@Processor('player-metrics')
export class PlayerMetricsConsumer {

  @EventPattern('player.registered')
  async handleRegistration(data: PlayerRegisteredEvent) {
    // Increment affiliate's registration count
    // Update period metrics cache (Redis)
  }

  @EventPattern('player.first-deposit')
  async handleFTD(data: FirstDepositEvent) {
    // Track FTD count and amount per affiliate
    // Trigger commission calculation if CPA deal
  }

  @EventPattern('player.activity-summary')
  async handleActivitySummary(data: ActivitySummaryEvent) {
    // Daily aggregated: turnover, win/loss, bonus
    // Update materialized metrics in Redis/DB
  }
}
```

### HTTP Clients

```typescript
// src/clients/money-matrix.client.ts
@Injectable()
export class MoneyMatrixClient {
  async getPlayerTransactions(playerId: string, filters: TransactionFilters)
  async getAffiliatePlayerBalances(affiliateId: string)
}

// src/clients/casino-engine.client.ts
@Injectable()
export class CasinoEngineClient {
  async getPlayerBettingHistory(playerId: string, dateRange: DateRange)
  async getGameTypeBreakdown(affiliateId: string, period: string)
}
```

### Caching Strategy

| Data | Storage | TTL | Refresh |
|------|---------|-----|---------|
| Dashboard metrics | Redis | 5 min | Kafka events |
| Member search | None | - | Real-time |
| Performance reports | Redis | 15 min | On request |
| Commission summaries | Redis | 1 hour | On request |

---

## 5. Async Export System

### Bull Queue Setup

```typescript
// src/modules/reporting/export.processor.ts
@Processor('export-jobs')
export class ExportProcessor {

  @Process('generate-report')
  async generateReport(job: Job<ExportJobData>) {
    const { jobId, reportType, filters, format } = job.data;

    // 1. Update job status to PROCESSING
    // 2. Fetch data in batches (1000 rows per batch)
    // 3. Generate CSV/XLSX using exceljs
    // 4. Upload to S3/MinIO
    // 5. Update job with fileUrl, fileSize
    // 6. Notify user via WebSocket/email
  }
}
```

### Notification Flow

```
User Request → Create ExportJob (PENDING) → Add to Bull Queue
                                                    ↓
                                            Process in Background
                                                    ↓
                              ┌─────────────────────┴────────────────────┐
                              ↓                                          ↓
                        WebSocket                                   Email
                   (notification-gateway)                      (notification-gateway)
                              ↓                                          ↓
                    { type: 'export-ready',                   "Your report is ready"
                      jobId, fileUrl }                         [Download Link]
```

### Export Endpoints

- `POST /reports/:affiliateId/:reportType/export` → Returns `{ jobId, status: "PENDING" }`
- `GET /reports/exports/:jobId` → Returns `{ status, fileUrl?, progress? }`
- `GET /reports/exports/:jobId/download` → Redirects to signed S3 URL (15-min expiry)

---

## 6. MFS Account System

### Validation Rules

```typescript
export const MFS_VALIDATION_RULES = {
  BKASH: {
    pattern: /^01[3-9]\d{8}$/,  // Bangladesh mobile: 013-019 prefix
    length: 11,
    accountTypes: ['PERSONAL', 'AGENT', 'MERCHANT'],
  },
  NAGAD: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL', 'MERCHANT'],
  },
  ROCKET: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL', 'AGENT'],
  },
  UPAY: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL'],
  },
};
```

### Service Interface (Future-Ready)

```typescript
@Injectable()
export class MFSAccountService {
  // Current: Storage + Validation
  async create(dto: CreateMFSAccountDto): Promise<MFSAccount>
  async findByAffiliate(affiliateId: string): Promise<MFSAccount[]>
  async delete(id: string): Promise<void>
  async setPrimary(affiliateId: string, accountId: string): Promise<void>

  // Future: Integration hooks (no-op for now)
  async verifyAccount(account: MFSAccount): Promise<VerificationResult>
  async initiateTransfer(account: MFSAccount, amount: number): Promise<TransferResult>
}
```

---

## 7. Bug Fixes (P0)

### 1. Member Search - Empty Params Filtering

```typescript
// Fix: Only add filters for non-empty values
if (query.username?.trim()) {
  where.username = { contains: query.username, mode: 'insensitive' };
}
if (query.currencyType?.trim()) {
  where.currency = query.currencyType;
}
```

### 2. Available Domains - Return Tenant Config

```typescript
// Fix: Query tenant domain config instead of hardcoded values
const tenantConfig = await this.whitelabelClient.getTenantDomains(affiliate.tenantId);
return tenantConfig.playerDomains; // ["www.goldplay.net"]
```

### 3. Postback Config - Correct Affiliate Domain

```typescript
// Fix: Use affiliate subdomain, not player domain
return {
  playerSignupDomain: tenant.playerDomain,        // www.goldplay.net
  playerSignupPath: '/register?ref={code}',
  affiliateReferralDomain: tenant.affiliateDomain, // affiliate.goldplay.net
  affiliateReferralPath: '/register?ref={code}',
};
```

### 4. Period Metrics - Add Missing Fields

```typescript
return {
  ...existingMetrics,
  summary: await this.calculateSummary(affiliateId),
  commissionBreakdown: await this.getCommissionBreakdown(affiliateId),
};
```

---

## 8. Implementation Phases

### Phase 1 - Foundation (P0 fixes + schema)

1. Prisma schema migration (new models, extended fields)
2. Fix member search empty params filtering
3. Fix available domains to use tenant config
4. Fix postback config affiliate domain
5. Add summary/commissionBreakdown to period-metrics

### Phase 2 - Reporting (P1)

6. Commission summary endpoint with full breakdown
7. Commission list endpoint with pagination
8. Player performance report
9. Registrations & FTDs report
10. Contact info update endpoint (PATCH /auth/me/contact)

### Phase 3 - Network & Hierarchy (P2)

11. Downline tree endpoint
12. Upline chain endpoint
13. Network stats endpoint
14. Downline performance report

### Phase 4 - Financial & Marketing (P3)

15. MFS account CRUD
16. Bank account enhancements
17. Affiliate links CRUD
18. Payout status/history endpoints
19. Export system (Bull queue + S3)

---

## 9. New Files to Create

```
src/modules/
├── affiliate/
│   ├── mfs-account.service.ts
│   ├── dto/mfs-account.dto.ts
│   └── validators/mfs.validator.ts
├── marketing/
│   └── domain.service.ts
├── reporting/
│   ├── export.service.ts
│   ├── export.processor.ts
│   ├── dto/export-job.dto.ts
│   └── consumers/player-metrics.consumer.ts
└── clients/
    ├── money-matrix.client.ts
    └── casino-engine.client.ts

prisma/
└── migrations/
    └── YYYYMMDD_affiliate_backend_updates/
        └── migration.sql
```

---

## 10. Dependencies to Add

```json
{
  "@nestjs/bull": "^10.x",
  "bull": "^4.x",
  "exceljs": "^4.x",
  "@aws-sdk/client-s3": "^3.x",
  "@aws-sdk/s3-request-presigner": "^3.x"
}
```

---

## Reference

- [Backend API Requirements](../../NexusGamesFrontend/nexus-affiliator-portal/docs/BACKEND_API_REQUIREMENTS.md)
