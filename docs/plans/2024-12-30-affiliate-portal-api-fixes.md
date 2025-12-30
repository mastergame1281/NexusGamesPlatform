# Affiliate Portal API Fixes Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix all 404 errors in the Affiliate Portal by adding missing Kong routes, correcting frontend API paths, and implementing missing backend endpoints.

**Architecture:** Three-layer fix: (1) Add Kong routes for `/partner/affiliates/*` and `/partner/tracking/*`, (2) Update frontend API endpoints to match backend paths where they differ, (3) Implement 8 missing backend endpoints in partner-matrix service.

**Tech Stack:** Kong API Gateway (YAML config), React/TypeScript frontend, NestJS backend

---

## Phase 1: Kong Route Configuration

### Task 1.1: Add Affiliate Self-Service Kong Route

**Files:**
- Modify: `infrastructure/k8s/kong/kong-config.yaml` (find services section for partner-matrix)

**Step 1: Locate Kong config file**

Run: `grep -r "partner-matrix" infrastructure/ --include="*.yaml" -l`
Expected: Find kong config file path

**Step 2: Add affiliate route after existing partner routes**

Add this route to the partner-matrix service routes section:

```yaml
- name: affiliate-self-service
  paths:
    - /partner/affiliates/(.*)
  methods:
    - GET
    - POST
    - PUT
    - PATCH
    - DELETE
  strip_path: false
  plugins:
    - name: cors
    - name: jwt
      config:
        claims_to_verify:
          - exp
```

**Step 3: Verify YAML syntax**

Run: `python -c "import yaml; yaml.safe_load(open('infrastructure/k8s/kong/kong-config.yaml'))"`
Expected: No errors

**Step 4: Commit**

```bash
git add infrastructure/k8s/kong/kong-config.yaml
git commit -m "feat(kong): add /partner/affiliates/* route to partner-matrix"
```

---

### Task 1.2: Add Tracking Kong Route

**Files:**
- Modify: `infrastructure/k8s/kong/kong-config.yaml`

**Step 1: Add tracking route after affiliate route**

```yaml
- name: affiliate-tracking
  paths:
    - /partner/tracking/(.*)
  methods:
    - GET
    - POST
  strip_path: false
  plugins:
    - name: cors
    - name: jwt
      config:
        claims_to_verify:
          - exp
```

**Step 2: Verify YAML syntax**

Run: `python -c "import yaml; yaml.safe_load(open('infrastructure/k8s/kong/kong-config.yaml'))"`
Expected: No errors

**Step 3: Commit**

```bash
git add infrastructure/k8s/kong/kong-config.yaml
git commit -m "feat(kong): add /partner/tracking/* route to partner-matrix"
```

---

## Phase 2: Frontend API Path Corrections

### Task 2.1: Fix Links API Endpoints

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal\src\api\endpoints\links.ts`

**Step 1: Update getAffiliateLinks path**

Change:
```typescript
export const getAffiliateLinks = (affiliateId: string, params?: LinkQueryParams) =>
  apiClient.get(`/affiliates/${affiliateId}/links`, { params });
```

To:
```typescript
export const getAffiliateLinks = (affiliateId: string, params?: LinkQueryParams) =>
  apiClient.get(`/marketing/links/${affiliateId}`, { params });
```

**Step 2: Update getAffiliateLinkById path**

Change:
```typescript
export const getAffiliateLinkById = (affiliateId: string, linkId: string) =>
  apiClient.get(`/affiliates/${affiliateId}/links/${linkId}`);
```

To:
```typescript
export const getAffiliateLinkById = (affiliateId: string, linkId: string) =>
  apiClient.get(`/marketing/links/${affiliateId}/${linkId}`);
```

**Step 3: Update createAffiliateLink path**

Change:
```typescript
export const createAffiliateLink = (affiliateId: string, data: CreateLinkDto) =>
  apiClient.post(`/affiliates/${affiliateId}/links`, data);
```

To:
```typescript
export const createAffiliateLink = (affiliateId: string, data: CreateLinkDto) =>
  apiClient.post(`/marketing/links/${affiliateId}`, data);
```

**Step 4: Update updateAffiliateLink path**

Change:
```typescript
export const updateAffiliateLink = (affiliateId: string, linkId: string, data: UpdateLinkDto) =>
  apiClient.patch(`/affiliates/${affiliateId}/links/${linkId}`, data);
```

To:
```typescript
export const updateAffiliateLink = (affiliateId: string, linkId: string, data: UpdateLinkDto) =>
  apiClient.patch(`/marketing/links/${affiliateId}/${linkId}`, data);
```

**Step 5: Update deleteAffiliateLink path**

Change:
```typescript
export const deleteAffiliateLink = (affiliateId: string, linkId: string) =>
  apiClient.delete(`/affiliates/${affiliateId}/links/${linkId}`);
```

To:
```typescript
export const deleteAffiliateLink = (affiliateId: string, linkId: string) =>
  apiClient.delete(`/marketing/links/${affiliateId}/${linkId}`);
```

**Step 6: Update toggleLinkStatus path**

Change:
```typescript
export const toggleLinkStatus = (affiliateId: string, linkId: string) =>
  apiClient.post(`/affiliates/${affiliateId}/links/${linkId}/toggle-status`);
```

To:
```typescript
export const toggleLinkStatus = (affiliateId: string, linkId: string) =>
  apiClient.post(`/marketing/links/${affiliateId}/${linkId}/toggle-status`);
```

**Step 7: Update getLinkStats path**

Change:
```typescript
export const getLinkStats = (affiliateId: string, linkId: string, params?: { period?: string }) =>
  apiClient.get(`/affiliates/${affiliateId}/links/${linkId}/stats`, { params });
```

To:
```typescript
export const getLinkStats = (affiliateId: string, linkId: string, params?: { period?: string }) =>
  apiClient.get(`/marketing/links/${affiliateId}/${linkId}/stats`, { params });
```

**Step 8: Update getAvailableDomains path**

Change:
```typescript
export const getAvailableDomains = (affiliateId: string) =>
  apiClient.get(`/affiliates/${affiliateId}/links/available-domains`);
```

To:
```typescript
export const getAvailableDomains = (affiliateId: string) =>
  apiClient.get(`/marketing/links/${affiliateId}/domains`);
```

**Step 9: Commit**

```bash
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal
git add src/api/endpoints/links.ts
git commit -m "fix(api): correct links endpoints to use /marketing/links path"
```

---

### Task 2.2: Fix Member Search API Endpoints

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal\src\api\endpoints\memberSearch.ts`

**Step 1: Update searchMembers path**

Change:
```typescript
export const searchMembers = (affiliateId: string, params?: MemberSearchParams) =>
  apiClient.get(`/affiliates/${affiliateId}/members/search`, { params });
```

To:
```typescript
export const searchMembers = (affiliateId: string, params?: MemberSearchParams) =>
  apiClient.get(`/reports/${affiliateId}/members`, { params });
```

**Step 2: Comment out unimplemented endpoints with TODO**

```typescript
// TODO: Backend endpoint not implemented - needs partner-matrix implementation
// export const getMemberDetails = (affiliateId: string, username: string) =>
//   apiClient.get(`/affiliates/${affiliateId}/members/${username}`);

// TODO: Backend endpoint not implemented - needs partner-matrix implementation
// export const exportMembers = (affiliateId: string, params?: MemberSearchParams & { format?: string }) =>
//   apiClient.get(`/affiliates/${affiliateId}/members/export`, { params, responseType: 'blob' });

// TODO: Backend endpoint not implemented - needs partner-matrix implementation
// export const getMemberActivity = (affiliateId: string, username: string) =>
//   apiClient.get(`/affiliates/${affiliateId}/members/${username}/activity`);

// TODO: Backend endpoint not implemented - needs partner-matrix implementation
// export const getMemberBettingHistory = (affiliateId: string, username: string, params?: PaginationParams) =>
//   apiClient.get(`/affiliates/${affiliateId}/members/${username}/betting-history`, { params });

// TODO: Backend endpoint not implemented - needs partner-matrix implementation
// export const getMemberTransactions = (affiliateId: string, username: string, params?: TransactionParams) =>
//   apiClient.get(`/affiliates/${affiliateId}/members/${username}/transactions`, { params });
```

**Step 3: Commit**

```bash
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal
git add src/api/endpoints/memberSearch.ts
git commit -m "fix(api): correct member search to use /reports path, comment out unimplemented endpoints"
```

---

### Task 2.3: Fix Performance Report API Endpoints

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal\src\api\endpoints\performanceReport.ts`

**Step 1: Update getPlayerPerformance path**

Change:
```typescript
export const getPlayerPerformance = (affiliateId: string, params?: PerformanceParams) =>
  apiClient.get(`/affiliates/${affiliateId}/reports/player-performance`, { params });
```

To:
```typescript
export const getPlayerPerformance = (affiliateId: string, params?: PerformanceParams) =>
  apiClient.get(`/reports/${affiliateId}/performance-stats`, { params });
```

**Step 2: Update getPerformanceSummary path**

Change:
```typescript
export const getPerformanceSummary = (affiliateId: string, params?: { dateFrom?: string; dateTo?: string }) =>
  apiClient.get(`/affiliates/${affiliateId}/reports/performance-summary`, { params });
```

To:
```typescript
export const getPerformanceSummary = (affiliateId: string, params?: { dateFrom?: string; dateTo?: string }) =>
  apiClient.get(`/reports/${affiliateId}/dashboard-stats`, { params });
```

**Step 3: Comment out unimplemented endpoints**

```typescript
// TODO: Backend endpoint not implemented - needs partner-matrix implementation
// export const getDownlinePerformance = (affiliateId: string, params?: PerformanceParams) =>
//   apiClient.get(`/affiliates/${affiliateId}/reports/downline-performance`, { params });

// TODO: Backend endpoint not implemented - needs partner-matrix implementation
// export const getDownlineList = (affiliateId: string) =>
//   apiClient.get(`/affiliates/${affiliateId}/downline/list`);

// TODO: Backend endpoint not implemented - needs partner-matrix implementation
// export const exportPlayerPerformance = (affiliateId: string, params?: ExportParams) =>
//   apiClient.get(`/affiliates/${affiliateId}/reports/player-performance/export`, { params, responseType: 'blob' });

// TODO: Backend endpoint not implemented - needs partner-matrix implementation
// export const exportDownlinePerformance = (affiliateId: string, params?: ExportParams) =>
//   apiClient.get(`/affiliates/${affiliateId}/reports/downline-performance/export`, { params, responseType: 'blob' });
```

**Step 4: Commit**

```bash
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal
git add src/api/endpoints/performanceReport.ts
git commit -m "fix(api): correct performance report paths, comment out unimplemented endpoints"
```

---

### Task 2.4: Fix Profile API Endpoints

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal\src\api\endpoints\profile.ts`

**Step 1: Update getLinkConfig path**

Change:
```typescript
export const getLinkConfig = (affiliateId: string) =>
  apiClient.get(`/affiliates/${affiliateId}/link-config`);
```

To:
```typescript
export const getLinkConfig = (affiliateId: string) =>
  apiClient.get(`/affiliates/${affiliateId}/postback/config`);
```

**Step 2: Commit**

```bash
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal
git add src/api/endpoints/profile.ts
git commit -m "fix(api): correct link-config to use postback/config path"
```

---

### Task 2.5: Fix KYC API Endpoints

**Files:**
- Modify: `G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal\src\api\endpoints\kyc.ts`

**Step 1: Comment out unimplemented upload endpoint**

```typescript
// TODO: Backend endpoint not implemented - KYC upload needs partner-matrix implementation
// Currently only /kyc/submit exists which accepts documents in the request body
// export const uploadKycDocument = (affiliateId: string, formData: FormData) =>
//   apiClient.post(`/affiliates/${affiliateId}/kyc/upload`, formData, {
//     headers: { 'Content-Type': 'multipart/form-data' }
//   });
```

**Step 2: Commit**

```bash
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal
git add src/api/endpoints/kyc.ts
git commit -m "fix(api): comment out unimplemented kyc upload endpoint"
```

---

## Phase 3: Backend Endpoint Implementation (Partner-Matrix)

### Task 3.1: Create Member Details Endpoint

**Files:**
- Create: `agents/partner-matrix/src/modules/affiliates/dto/member-details.dto.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.controller.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.service.ts`
- Create: `agents/partner-matrix/src/modules/affiliates/tests/member-details.spec.ts`

**Step 1: Create the DTO**

```typescript
// agents/partner-matrix/src/modules/affiliates/dto/member-details.dto.ts
import { ApiProperty } from '@nestjs/swagger';

export class MemberDetailsResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  username: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  registeredAt: Date;

  @ApiProperty()
  lastLoginAt: Date;

  @ApiProperty()
  status: string;

  @ApiProperty()
  totalDeposits: number;

  @ApiProperty()
  totalWithdrawals: number;

  @ApiProperty()
  totalBets: number;

  @ApiProperty()
  netRevenue: number;

  @ApiProperty()
  currency: string;
}
```

**Step 2: Add service method**

Add to `affiliates.service.ts`:

```typescript
async getMemberDetails(affiliateId: string, username: string, tenantId: string): Promise<MemberDetailsResponseDto> {
  // Verify affiliate owns this member
  const affiliate = await this.affiliateRepository.findOne({
    where: { id: affiliateId, tenantId }
  });

  if (!affiliate) {
    throw new NotFoundException('Affiliate not found');
  }

  // Query player data from tracking/attribution
  const player = await this.playerRepository.findOne({
    where: {
      username,
      affiliateId,
      tenantId
    }
  });

  if (!player) {
    throw new NotFoundException('Member not found');
  }

  // Aggregate stats
  const stats = await this.getPlayerStats(player.id, tenantId);

  return {
    id: player.id,
    username: player.username,
    email: player.email,
    registeredAt: player.createdAt,
    lastLoginAt: player.lastLoginAt,
    status: player.status,
    totalDeposits: stats.totalDeposits,
    totalWithdrawals: stats.totalWithdrawals,
    totalBets: stats.totalBets,
    netRevenue: stats.netRevenue,
    currency: player.currency,
  };
}
```

**Step 3: Add controller endpoint**

Add to `affiliates.controller.ts`:

```typescript
@Get(':id/members/:username')
@ApiOperation({ summary: 'Get member details by username' })
@ApiParam({ name: 'id', description: 'Affiliate ID' })
@ApiParam({ name: 'username', description: 'Member username' })
@ApiResponse({ status: 200, type: MemberDetailsResponseDto })
async getMemberDetails(
  @Param('id') affiliateId: string,
  @Param('username') username: string,
  @CurrentUser() user: JwtPayload,
): Promise<MemberDetailsResponseDto> {
  return this.affiliatesService.getMemberDetails(affiliateId, username, user.tenantId);
}
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliates/
git commit -m "feat(partner-matrix): add GET /affiliates/:id/members/:username endpoint"
```

---

### Task 3.2: Create Member Export Endpoint

**Files:**
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.controller.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.service.ts`

**Step 1: Add service method**

```typescript
async exportMembers(
  affiliateId: string,
  params: MemberSearchParams & { format?: 'csv' | 'xlsx' },
  tenantId: string
): Promise<Buffer> {
  const members = await this.searchMembers(affiliateId, params, tenantId);

  if (params.format === 'xlsx') {
    return this.exportService.toXlsx(members.data, 'members');
  }

  return this.exportService.toCsv(members.data, 'members');
}
```

**Step 2: Add controller endpoint**

```typescript
@Get(':id/members/export')
@ApiOperation({ summary: 'Export member search results' })
@ApiParam({ name: 'id', description: 'Affiliate ID' })
@ApiQuery({ name: 'format', enum: ['csv', 'xlsx'], required: false })
@Header('Content-Type', 'application/octet-stream')
async exportMembers(
  @Param('id') affiliateId: string,
  @Query() params: MemberSearchParams & { format?: 'csv' | 'xlsx' },
  @CurrentUser() user: JwtPayload,
  @Res() res: Response,
): Promise<void> {
  const buffer = await this.affiliatesService.exportMembers(affiliateId, params, user.tenantId);
  const filename = `members-${affiliateId}-${Date.now()}.${params.format || 'csv'}`;

  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
}
```

**Step 3: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliates/
git commit -m "feat(partner-matrix): add GET /affiliates/:id/members/export endpoint"
```

---

### Task 3.3: Create Member Activity Endpoint

**Files:**
- Create: `agents/partner-matrix/src/modules/affiliates/dto/member-activity.dto.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.controller.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.service.ts`

**Step 1: Create the DTO**

```typescript
// agents/partner-matrix/src/modules/affiliates/dto/member-activity.dto.ts
import { ApiProperty } from '@nestjs/swagger';

export class MemberActivityResponseDto {
  @ApiProperty()
  playerId: string;

  @ApiProperty()
  username: string;

  @ApiProperty()
  lastLoginAt: Date;

  @ApiProperty()
  totalSessions: number;

  @ApiProperty()
  avgSessionDuration: number;

  @ApiProperty()
  totalDeposits: number;

  @ApiProperty()
  depositCount: number;

  @ApiProperty()
  totalWithdrawals: number;

  @ApiProperty()
  withdrawalCount: number;

  @ApiProperty()
  totalBets: number;

  @ApiProperty()
  betCount: number;

  @ApiProperty()
  favoriteGames: string[];

  @ApiProperty()
  lastActivityAt: Date;
}
```

**Step 2: Add service method**

```typescript
async getMemberActivity(affiliateId: string, username: string, tenantId: string): Promise<MemberActivityResponseDto> {
  const player = await this.validateMemberAccess(affiliateId, username, tenantId);

  const [sessions, transactions, bets] = await Promise.all([
    this.sessionRepository.find({ where: { playerId: player.id, tenantId } }),
    this.transactionRepository.find({ where: { playerId: player.id, tenantId } }),
    this.betRepository.find({ where: { playerId: player.id, tenantId } }),
  ]);

  const deposits = transactions.filter(t => t.type === 'DEPOSIT');
  const withdrawals = transactions.filter(t => t.type === 'WITHDRAWAL');

  return {
    playerId: player.id,
    username: player.username,
    lastLoginAt: player.lastLoginAt,
    totalSessions: sessions.length,
    avgSessionDuration: this.calculateAvgDuration(sessions),
    totalDeposits: deposits.reduce((sum, d) => sum + d.amount, 0),
    depositCount: deposits.length,
    totalWithdrawals: withdrawals.reduce((sum, w) => sum + w.amount, 0),
    withdrawalCount: withdrawals.length,
    totalBets: bets.reduce((sum, b) => sum + b.amount, 0),
    betCount: bets.length,
    favoriteGames: this.getTopGames(bets, 5),
    lastActivityAt: this.getLastActivity(sessions, transactions, bets),
  };
}
```

**Step 3: Add controller endpoint**

```typescript
@Get(':id/members/:username/activity')
@ApiOperation({ summary: 'Get member activity summary' })
@ApiParam({ name: 'id', description: 'Affiliate ID' })
@ApiParam({ name: 'username', description: 'Member username' })
@ApiResponse({ status: 200, type: MemberActivityResponseDto })
async getMemberActivity(
  @Param('id') affiliateId: string,
  @Param('username') username: string,
  @CurrentUser() user: JwtPayload,
): Promise<MemberActivityResponseDto> {
  return this.affiliatesService.getMemberActivity(affiliateId, username, user.tenantId);
}
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliates/
git commit -m "feat(partner-matrix): add GET /affiliates/:id/members/:username/activity endpoint"
```

---

### Task 3.4: Create Member Betting History Endpoint

**Files:**
- Create: `agents/partner-matrix/src/modules/affiliates/dto/betting-history.dto.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.controller.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.service.ts`

**Step 1: Create the DTO**

```typescript
// agents/partner-matrix/src/modules/affiliates/dto/betting-history.dto.ts
import { ApiProperty } from '@nestjs/swagger';

export class BetRecordDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  gameId: string;

  @ApiProperty()
  gameName: string;

  @ApiProperty()
  betAmount: number;

  @ApiProperty()
  winAmount: number;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  createdAt: Date;
}

export class BettingHistoryResponseDto {
  @ApiProperty({ type: [BetRecordDto] })
  data: BetRecordDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
```

**Step 2: Add service method**

```typescript
async getMemberBettingHistory(
  affiliateId: string,
  username: string,
  params: PaginatedQueryDto & { startDate?: string; endDate?: string },
  tenantId: string,
): Promise<BettingHistoryResponseDto> {
  const player = await this.validateMemberAccess(affiliateId, username, tenantId);

  const query = this.betRepository.createQueryBuilder('bet')
    .where('bet.playerId = :playerId', { playerId: player.id })
    .andWhere('bet.tenantId = :tenantId', { tenantId });

  if (params.startDate) {
    query.andWhere('bet.createdAt >= :startDate', { startDate: params.startDate });
  }
  if (params.endDate) {
    query.andWhere('bet.createdAt <= :endDate', { endDate: params.endDate });
  }

  const [bets, total] = await query
    .orderBy('bet.createdAt', 'DESC')
    .skip((params.page - 1) * params.limit)
    .take(params.limit)
    .getManyAndCount();

  return {
    data: bets.map(bet => ({
      id: bet.id,
      gameId: bet.gameId,
      gameName: bet.gameName,
      betAmount: bet.amount,
      winAmount: bet.winAmount,
      currency: bet.currency,
      status: bet.status,
      createdAt: bet.createdAt,
    })),
    total,
    page: params.page,
    limit: params.limit,
    totalPages: Math.ceil(total / params.limit),
  };
}
```

**Step 3: Add controller endpoint**

```typescript
@Get(':id/members/:username/betting-history')
@ApiOperation({ summary: 'Get member betting history' })
@ApiParam({ name: 'id', description: 'Affiliate ID' })
@ApiParam({ name: 'username', description: 'Member username' })
@ApiQuery({ name: 'page', required: false, type: Number })
@ApiQuery({ name: 'limit', required: false, type: Number })
@ApiQuery({ name: 'startDate', required: false })
@ApiQuery({ name: 'endDate', required: false })
@ApiResponse({ status: 200, type: BettingHistoryResponseDto })
async getMemberBettingHistory(
  @Param('id') affiliateId: string,
  @Param('username') username: string,
  @Query() params: PaginatedQueryDto & { startDate?: string; endDate?: string },
  @CurrentUser() user: JwtPayload,
): Promise<BettingHistoryResponseDto> {
  return this.affiliatesService.getMemberBettingHistory(affiliateId, username, params, user.tenantId);
}
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliates/
git commit -m "feat(partner-matrix): add GET /affiliates/:id/members/:username/betting-history endpoint"
```

---

### Task 3.5: Create Member Transactions Endpoint

**Files:**
- Create: `agents/partner-matrix/src/modules/affiliates/dto/member-transactions.dto.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.controller.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.service.ts`

**Step 1: Create the DTO**

```typescript
// agents/partner-matrix/src/modules/affiliates/dto/member-transactions.dto.ts
import { ApiProperty } from '@nestjs/swagger';

export class TransactionRecordDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  type: 'DEPOSIT' | 'WITHDRAWAL';

  @ApiProperty()
  amount: number;

  @ApiProperty()
  currency: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  paymentMethod: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  completedAt: Date;
}

export class MemberTransactionsResponseDto {
  @ApiProperty({ type: [TransactionRecordDto] })
  data: TransactionRecordDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}
```

**Step 2: Add service method**

```typescript
async getMemberTransactions(
  affiliateId: string,
  username: string,
  params: PaginatedQueryDto & { type?: 'DEPOSIT' | 'WITHDRAWAL' },
  tenantId: string,
): Promise<MemberTransactionsResponseDto> {
  const player = await this.validateMemberAccess(affiliateId, username, tenantId);

  const query = this.transactionRepository.createQueryBuilder('tx')
    .where('tx.playerId = :playerId', { playerId: player.id })
    .andWhere('tx.tenantId = :tenantId', { tenantId });

  if (params.type) {
    query.andWhere('tx.type = :type', { type: params.type });
  }

  const [transactions, total] = await query
    .orderBy('tx.createdAt', 'DESC')
    .skip((params.page - 1) * params.limit)
    .take(params.limit)
    .getManyAndCount();

  return {
    data: transactions.map(tx => ({
      id: tx.id,
      type: tx.type,
      amount: tx.amount,
      currency: tx.currency,
      status: tx.status,
      paymentMethod: tx.paymentMethod,
      createdAt: tx.createdAt,
      completedAt: tx.completedAt,
    })),
    total,
    page: params.page,
    limit: params.limit,
    totalPages: Math.ceil(total / params.limit),
  };
}
```

**Step 3: Add controller endpoint**

```typescript
@Get(':id/members/:username/transactions')
@ApiOperation({ summary: 'Get member deposit/withdrawal history' })
@ApiParam({ name: 'id', description: 'Affiliate ID' })
@ApiParam({ name: 'username', description: 'Member username' })
@ApiQuery({ name: 'page', required: false, type: Number })
@ApiQuery({ name: 'limit', required: false, type: Number })
@ApiQuery({ name: 'type', required: false, enum: ['DEPOSIT', 'WITHDRAWAL'] })
@ApiResponse({ status: 200, type: MemberTransactionsResponseDto })
async getMemberTransactions(
  @Param('id') affiliateId: string,
  @Param('username') username: string,
  @Query() params: PaginatedQueryDto & { type?: 'DEPOSIT' | 'WITHDRAWAL' },
  @CurrentUser() user: JwtPayload,
): Promise<MemberTransactionsResponseDto> {
  return this.affiliatesService.getMemberTransactions(affiliateId, username, params, user.tenantId);
}
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliates/
git commit -m "feat(partner-matrix): add GET /affiliates/:id/members/:username/transactions endpoint"
```

---

### Task 3.6: Create KYC Upload Endpoint

**Files:**
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.controller.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.service.ts`

**Step 1: Add service method**

```typescript
async uploadKycDocument(
  affiliateId: string,
  file: Express.Multer.File,
  documentType: string,
  tenantId: string,
): Promise<{ url: string; documentId: string }> {
  const affiliate = await this.affiliateRepository.findOne({
    where: { id: affiliateId, tenantId }
  });

  if (!affiliate) {
    throw new NotFoundException('Affiliate not found');
  }

  // Upload to storage (Azure Blob, S3, etc.)
  const uploadResult = await this.storageService.upload(
    file.buffer,
    `kyc/${tenantId}/${affiliateId}/${documentType}-${Date.now()}.${file.originalname.split('.').pop()}`,
    file.mimetype,
  );

  // Create document record
  const document = await this.kycDocumentRepository.save({
    affiliateId,
    tenantId,
    type: documentType,
    url: uploadResult.url,
    status: 'PENDING',
    uploadedAt: new Date(),
  });

  return {
    url: uploadResult.url,
    documentId: document.id,
  };
}
```

**Step 2: Add controller endpoint**

```typescript
@Post(':id/kyc/upload')
@ApiOperation({ summary: 'Upload KYC document' })
@ApiParam({ name: 'id', description: 'Affiliate ID' })
@ApiConsumes('multipart/form-data')
@ApiBody({
  schema: {
    type: 'object',
    properties: {
      file: { type: 'string', format: 'binary' },
      documentType: { type: 'string', enum: ['ID_FRONT', 'ID_BACK', 'PROOF_OF_ADDRESS', 'SELFIE'] },
    },
  },
})
@UseInterceptors(FileInterceptor('file'))
async uploadKycDocument(
  @Param('id') affiliateId: string,
  @UploadedFile() file: Express.Multer.File,
  @Body('documentType') documentType: string,
  @CurrentUser() user: JwtPayload,
): Promise<{ url: string; documentId: string }> {
  if (!file) {
    throw new BadRequestException('File is required');
  }
  return this.affiliatesService.uploadKycDocument(affiliateId, file, documentType, user.tenantId);
}
```

**Step 3: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliates/
git commit -m "feat(partner-matrix): add POST /affiliates/:id/kyc/upload endpoint"
```

---

### Task 3.7: Create Downline Performance Report Endpoint

**Files:**
- Create: `agents/partner-matrix/src/modules/affiliates/dto/downline-performance.dto.ts`
- Modify: `agents/partner-matrix/src/modules/reports/reports.controller.ts`
- Modify: `agents/partner-matrix/src/modules/reports/reports.service.ts`

**Step 1: Create the DTO**

```typescript
// agents/partner-matrix/src/modules/affiliates/dto/downline-performance.dto.ts
import { ApiProperty } from '@nestjs/swagger';

export class DownlineAffiliatePerformanceDto {
  @ApiProperty()
  affiliateId: string;

  @ApiProperty()
  affiliateCode: string;

  @ApiProperty()
  affiliateName: string;

  @ApiProperty()
  level: number;

  @ApiProperty()
  registrations: number;

  @ApiProperty()
  ftds: number;

  @ApiProperty()
  deposits: number;

  @ApiProperty()
  netRevenue: number;

  @ApiProperty()
  commission: number;

  @ApiProperty()
  currency: string;
}

export class DownlinePerformanceResponseDto {
  @ApiProperty({ type: [DownlineAffiliatePerformanceDto] })
  data: DownlineAffiliatePerformanceDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  summary: {
    totalRegistrations: number;
    totalFtds: number;
    totalDeposits: number;
    totalNetRevenue: number;
    totalCommission: number;
  };
}
```

**Step 2: Add service method to reports.service.ts**

```typescript
async getDownlinePerformance(
  affiliateId: string,
  params: PerformanceQueryDto,
  tenantId: string,
): Promise<DownlinePerformanceResponseDto> {
  // Get all downline affiliates
  const downline = await this.affiliateRepository.find({
    where: { parentId: affiliateId, tenantId },
  });

  const downlineIds = downline.map(d => d.id);

  // Aggregate performance for each downline affiliate
  const performanceData = await Promise.all(
    downline.map(async (affiliate) => {
      const stats = await this.getAffiliateStats(affiliate.id, params, tenantId);
      return {
        affiliateId: affiliate.id,
        affiliateCode: affiliate.code,
        affiliateName: affiliate.name,
        level: affiliate.level,
        registrations: stats.registrations,
        ftds: stats.ftds,
        deposits: stats.deposits,
        netRevenue: stats.netRevenue,
        commission: stats.commission,
        currency: affiliate.currency,
      };
    })
  );

  // Calculate summary
  const summary = {
    totalRegistrations: performanceData.reduce((sum, d) => sum + d.registrations, 0),
    totalFtds: performanceData.reduce((sum, d) => sum + d.ftds, 0),
    totalDeposits: performanceData.reduce((sum, d) => sum + d.deposits, 0),
    totalNetRevenue: performanceData.reduce((sum, d) => sum + d.netRevenue, 0),
    totalCommission: performanceData.reduce((sum, d) => sum + d.commission, 0),
  };

  // Paginate
  const start = (params.page - 1) * params.limit;
  const paginatedData = performanceData.slice(start, start + params.limit);

  return {
    data: paginatedData,
    total: performanceData.length,
    page: params.page,
    limit: params.limit,
    summary,
  };
}
```

**Step 3: Add controller endpoint**

Add to `reports.controller.ts`:

```typescript
@Get(':affiliateId/downline-performance')
@ApiOperation({ summary: 'Get downline affiliates performance report' })
@ApiParam({ name: 'affiliateId', description: 'Parent Affiliate ID' })
@ApiResponse({ status: 200, type: DownlinePerformanceResponseDto })
async getDownlinePerformance(
  @Param('affiliateId') affiliateId: string,
  @Query() params: PerformanceQueryDto,
  @CurrentUser() user: JwtPayload,
): Promise<DownlinePerformanceResponseDto> {
  return this.reportsService.getDownlinePerformance(affiliateId, params, user.tenantId);
}
```

**Step 4: Commit**

```bash
git add agents/partner-matrix/src/modules/reports/
git add agents/partner-matrix/src/modules/affiliates/dto/
git commit -m "feat(partner-matrix): add GET /reports/:affiliateId/downline-performance endpoint"
```

---

### Task 3.8: Create Downline List Endpoint

**Files:**
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.controller.ts`
- Modify: `agents/partner-matrix/src/modules/affiliates/affiliates.service.ts`

**Step 1: Add service method**

```typescript
async getDownlineList(affiliateId: string, tenantId: string): Promise<{ id: string; code: string; name: string }[]> {
  const downline = await this.affiliateRepository.find({
    where: { parentId: affiliateId, tenantId },
    select: ['id', 'code', 'name'],
    order: { name: 'ASC' },
  });

  return downline.map(d => ({
    id: d.id,
    code: d.code,
    name: d.name,
  }));
}
```

**Step 2: Add controller endpoint**

```typescript
@Get(':id/downline/list')
@ApiOperation({ summary: 'Get list of downline affiliates for filtering' })
@ApiParam({ name: 'id', description: 'Affiliate ID' })
@ApiResponse({ status: 200, type: [Object] })
async getDownlineList(
  @Param('id') affiliateId: string,
  @CurrentUser() user: JwtPayload,
): Promise<{ id: string; code: string; name: string }[]> {
  return this.affiliatesService.getDownlineList(affiliateId, user.tenantId);
}
```

**Step 3: Commit**

```bash
git add agents/partner-matrix/src/modules/affiliates/
git commit -m "feat(partner-matrix): add GET /affiliates/:id/downline/list endpoint"
```

---

## Phase 4: Deploy and Verify

### Task 4.1: Deploy Kong Configuration

**Step 1: Apply Kong config to staging**

```bash
kubectl apply -f infrastructure/k8s/kong/kong-config.yaml -n applications
```

**Step 2: Verify routes are active**

```bash
curl -s http://localhost:8001/routes | jq '.data[] | select(.name | contains("affiliate"))'
```

Expected: See `affiliate-self-service` and `affiliate-tracking` routes

**Step 3: Commit deployment notes**

```bash
git add infrastructure/
git commit -m "chore(kong): deploy affiliate routes to staging"
```

---

### Task 4.2: Deploy Partner-Matrix Changes

**Step 1: Build and push image**

```bash
docker build -t nexusgamesstaging.azurecr.io/partner-matrix:affiliate-fixes -f agents/partner-matrix/Dockerfile .
docker push nexusgamesstaging.azurecr.io/partner-matrix:affiliate-fixes
```

**Step 2: Update deployment**

```bash
kubectl set image deployment/partner-matrix-nexusgames-service partner-matrix=nexusgamesstaging.azurecr.io/partner-matrix:affiliate-fixes -n applications
kubectl rollout status deployment/partner-matrix-nexusgames-service -n applications
```

**Step 3: Verify deployment**

```bash
kubectl get pods -n applications -l app=partner-matrix-nexusgames-service
```

Expected: Pods running with new image

---

### Task 4.3: Deploy Frontend Changes

**Step 1: Build frontend**

```bash
cd G:\nexdev\NexusGamesFrontend\nexus-affiliator-portal
npm run build
```

**Step 2: Deploy to staging**

Follow existing frontend deployment process (CDN upload, etc.)

---

### Task 4.4: End-to-End Verification

**Step 1: Test Kong routes**

```bash
# Test affiliate route
curl -s -H "Authorization: Bearer $TOKEN" https://api.staging.nexusgames.xyz/partner/affiliates/test-id/links

# Test tracking route
curl -s -H "Authorization: Bearer $TOKEN" https://api.staging.nexusgames.xyz/partner/tracking/stats/test-id
```

Expected: 200 OK or 404 (not found) but NOT 503 or routing errors

**Step 2: Test frontend flows**

1. Login to affiliate portal
2. Navigate to Links page - verify links load
3. Navigate to Member Search - verify search works
4. Navigate to Reports - verify reports load
5. Check KYC status page

**Step 3: Document any remaining issues**

Create follow-up ticket for any remaining 404s discovered during testing.

---

## Summary

| Phase | Tasks | Estimated Effort |
|-------|-------|------------------|
| Phase 1: Kong Routes | 2 tasks | Quick (config only) |
| Phase 2: Frontend Fixes | 5 tasks | Medium (path changes) |
| Phase 3: Backend Endpoints | 8 tasks | Larger (new code) |
| Phase 4: Deploy & Verify | 4 tasks | Medium (ops) |

**Total: 19 tasks**

**Priority Order:**
1. Kong routes (unblocks most issues immediately)
2. Frontend path corrections (fixes mismatches)
3. Backend endpoints (enables full functionality)
4. Deploy and verify

**Dependencies:**
- Phase 2 & 3 can run in parallel
- Phase 4 requires Phase 1-3 complete
