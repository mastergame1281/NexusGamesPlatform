# Missing Backend Endpoints Implementation Guide

## Overview
This document outlines the missing API endpoints required by the Admin Portal frontend. These endpoints need to be implemented across various microservices.

---

## 1. CASINO-ENGINE - Game Management Endpoints

### Service: `game-catalog`
### Controller: `game.controller.ts`

#### 1.1 Update Game Status
```typescript
// Add to game.controller.ts

@Put(':id/status')
@UseGuards(AdminAuthGuard)
async updateGameStatus(
  @Param('id') id: string,
  @Body() body: { status: 'ACTIVE' | 'INACTIVE' }
) {
  return this.gameService.updateStatus(id, body.status);
}
```

**Service Method:**
```typescript
// game.service.ts
async updateStatus(gameId: string, status: 'ACTIVE' | 'INACTIVE'): Promise<Game> {
  const game = await this.gameRepository.findOne({ where: { id: gameId } });
  if (!game) throw new NotFoundException('Game not found');

  game.isActive = status === 'ACTIVE';
  game.updatedAt = new Date();

  return this.gameRepository.save(game);
}
```

#### 1.2 Update Game Featured Status
```typescript
@Put(':id/featured')
@UseGuards(AdminAuthGuard)
async updateGameFeatured(
  @Param('id') id: string,
  @Body() body: { featured: boolean }
) {
  return this.gameService.updateFeatured(id, body.featured);
}
```

**Service Method:**
```typescript
async updateFeatured(gameId: string, featured: boolean): Promise<Game> {
  const game = await this.gameRepository.findOne({ where: { id: gameId } });
  if (!game) throw new NotFoundException('Game not found');

  game.isFeatured = featured;
  game.updatedAt = new Date();

  return this.gameRepository.save(game);
}
```

---

## 2. COMPLIANCE-ENGINE - Full Implementation Required

### Create new NestJS module: `compliance-engine`

#### 2.1 AML Alerts Controller
```typescript
// src/modules/aml/aml.controller.ts

@Controller('aml/alerts')
@UseGuards(AdminAuthGuard)
export class AmlAlertsController {
  constructor(private readonly amlService: AmlService) {}

  @Get()
  async getAlerts(
    @Query('status') status?: string,
    @Query('severity') severity?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    return this.amlService.findAlerts({ status, severity, page, limit });
  }

  @Put(':id/status')
  async updateAlertStatus(
    @Param('id') id: string,
    @Body() body: { status: 'REVIEWED' | 'ESCALATED' | 'DISMISSED'; notes?: string }
  ) {
    return this.amlService.updateAlertStatus(id, body.status, body.notes);
  }
}
```

#### 2.2 Responsible Gaming Controller
```typescript
// src/modules/responsible-gaming/rg.controller.ts

@Controller('responsible-gaming')
@UseGuards(AdminAuthGuard)
export class ResponsibleGamingController {
  constructor(private readonly rgService: ResponsibleGamingService) {}

  @Get('alerts')
  async getAlerts(
    @Query('playerId') playerId?: string,
    @Query('type') type?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    return this.rgService.findAlerts({ playerId, type, page, limit });
  }

  @Get('limits/:playerId')
  async getPlayerLimits(@Param('playerId') playerId: string) {
    return this.rgService.getPlayerLimits(playerId);
  }

  @Put('limits/:playerId')
  async updatePlayerLimits(
    @Param('playerId') playerId: string,
    @Body() limits: {
      dailyDeposit?: number;
      weeklyDeposit?: number;
      monthlyDeposit?: number;
      dailyLoss?: number;
      weeklyLoss?: number;
      monthlyLoss?: number;
      sessionTimeMinutes?: number;
    }
  ) {
    return this.rgService.updatePlayerLimits(playerId, limits);
  }
}
```

#### 2.3 Entity Definitions
```typescript
// AML Alert Entity
@Entity('aml_alerts')
export class AmlAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  playerId: string;

  @Column()
  alertType: string; // SUSPICIOUS_ACTIVITY, LARGE_TRANSACTION, VELOCITY, etc.

  @Column()
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

  @Column()
  status: 'OPEN' | 'REVIEWED' | 'ESCALATED' | 'DISMISSED';

  @Column('jsonb')
  details: Record<string, any>;

  @Column({ nullable: true })
  reviewedBy?: string;

  @Column({ nullable: true })
  reviewNotes?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

// RG Limits Entity
@Entity('player_rg_limits')
export class PlayerRgLimits {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  playerId: string;

  @Column('decimal', { nullable: true })
  dailyDeposit?: number;

  @Column('decimal', { nullable: true })
  weeklyDeposit?: number;

  @Column('decimal', { nullable: true })
  monthlyDeposit?: number;

  @Column('decimal', { nullable: true })
  dailyLoss?: number;

  @Column('decimal', { nullable: true })
  weeklyLoss?: number;

  @Column('decimal', { nullable: true })
  monthlyLoss?: number;

  @Column('int', { nullable: true })
  sessionTimeMinutes?: number;

  @Column({ nullable: true })
  coolingOffUntil?: Date;

  @Column({ nullable: true })
  selfExcludedUntil?: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
```

---

## 3. BONUS-ENGINE - Campaign Management

### Controller: `campaigns.controller.ts`
```typescript
@Controller('campaigns')
@UseGuards(AdminAuthGuard)
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get()
  async getCampaigns(
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    return this.campaignsService.findAll({ status, type, page, limit });
  }

  @Get(':id')
  async getCampaign(@Param('id') id: string) {
    return this.campaignsService.findOne(id);
  }

  @Post()
  async createCampaign(@Body() createDto: CreateCampaignDto) {
    return this.campaignsService.create(createDto);
  }

  @Put(':id')
  async updateCampaign(
    @Param('id') id: string,
    @Body() updateDto: UpdateCampaignDto
  ) {
    return this.campaignsService.update(id, updateDto);
  }

  @Put(':id/status')
  async updateCampaignStatus(
    @Param('id') id: string,
    @Body() body: { status: 'ACTIVE' | 'INACTIVE' | 'SCHEDULED' }
  ) {
    return this.campaignsService.updateStatus(id, body.status);
  }

  @Delete(':id')
  async deleteCampaign(@Param('id') id: string) {
    return this.campaignsService.remove(id);
  }

  @Get(':id/players')
  async getCampaignPlayers(
    @Param('id') id: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    return this.campaignsService.getPlayers(id, { page, limit });
  }
}
```

---

## 4. ANALYTICS-PLATFORM - Reporting Endpoints

### Controller: `analytics.controller.ts`
```typescript
@Controller()
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('revenue')
  @UseGuards(AdminAuthGuard)
  async getRevenueReport(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('currency') currency?: string
  ) {
    return this.analyticsService.getRevenueReport(startDate, endDate, currency);
  }

  @Get('players')
  @UseGuards(AdminAuthGuard)
  async getPlayersReport(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string
  ) {
    return this.analyticsService.getPlayersReport(startDate, endDate);
  }

  @Get('games')
  @UseGuards(AdminAuthGuard)
  async getGamesReport(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string
  ) {
    return this.analyticsService.getGamesReport(startDate, endDate);
  }

  @Get('bonuses')
  @UseGuards(AdminAuthGuard)
  async getBonusesReport(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string
  ) {
    return this.analyticsService.getBonusesReport(startDate, endDate);
  }
}
```

### Response DTOs
```typescript
// Revenue Report Response
interface RevenueReport {
  period: { startDate: string; endDate: string };
  ggr: number;           // Gross Gaming Revenue
  ngr: number;           // Net Gaming Revenue
  totalBets: number;
  totalWins: number;
  totalDeposits: number;
  totalWithdrawals: number;
  bonusCost: number;
  dailyBreakdown: {
    date: string;
    ggr: number;
    deposits: number;
    withdrawals: number;
    bets: number;
    wins: number;
  }[];
  currencyBreakdown: { currency: string; ggr: number; deposits: number }[];
}

// Players Report Response
interface PlayersReport {
  period: { startDate: string; endDate: string };
  totalRegistrations: number;
  totalActive: number;
  totalChurned: number;
  averageLtv: number;
  dailyRegistrations: { date: string; count: number }[];
  countryBreakdown: { country: string; count: number }[];
  topPlayers: { playerId: string; username: string; revenue: number; deposits: number }[];
}

// Games Report Response
interface GamesReport {
  period: { startDate: string; endDate: string };
  totalBets: number;
  totalWins: number;
  houseEdge: number;
  topGames: { gameId: string; name: string; provider: string; bets: number; revenue: number; plays: number }[];
  providerBreakdown: { provider: string; bets: number; revenue: number; gamesCount: number }[];
}
```

---

## 5. MONEY-MATRIX - Financial Reports

### Add to existing controller or create new:
```typescript
@Controller('reports')
@UseGuards(AdminAuthGuard)
export class FinancialReportsController {
  constructor(private readonly reportsService: FinancialReportsService) {}

  @Get()
  async getFinancialReports(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    return this.reportsService.getFinancialSummary(startDate, endDate);
  }
}
```

---

## Kong Gateway Configuration

Ensure Kong routes are configured to forward requests correctly:

```yaml
services:
  - name: gammatrix-core
    url: http://gammatrix-core:3000
    routes:
      - name: auth-routes
        paths: ["/auth"]
      - name: players-routes
        paths: ["/players"]
      - name: wallets-routes
        paths: ["/wallets"]
      - name: admin-routes
        paths: ["/api/v1/admin"]
      - name: compliance-kyc-routes
        paths: ["/api/v1/compliance"]

  - name: casino-engine
    url: http://casino-engine:3000
    routes:
      - name: games-routes
        paths: ["/games"]
      - name: providers-routes
        paths: ["/providers"]
      - name: aggregator-routes
        paths: ["/aggregator"]

  - name: money-matrix
    url: http://money-matrix:3000
    routes:
      - name: transactions-routes
        paths: ["/transactions"]
      - name: withdrawals-routes
        paths: ["/withdrawals"]
      - name: payments-routes
        paths: ["/payments"]

  - name: partner-matrix
    url: http://partner-matrix:3000
    routes:
      - name: affiliates-routes
        paths: ["/affiliates"]
      - name: commissions-routes
        paths: ["/commissions"]
      - name: reports-routes
        paths: ["/reports"]

  - name: compliance-engine
    url: http://compliance-engine:3000
    routes:
      - name: aml-routes
        paths: ["/compliance/aml"]
      - name: rg-routes
        paths: ["/compliance/responsible-gaming"]

  - name: bonus-engine
    url: http://bonus-engine:3000
    routes:
      - name: bonus-campaigns-routes
        paths: ["/bonus/campaigns"]

  - name: analytics-platform
    url: http://analytics-platform:3000
    routes:
      - name: analytics-routes
        paths: ["/analytics"]

  - name: white-label-engine
    url: http://white-label-engine:3000
    routes:
      - name: tenants-routes
        paths: ["/tenants"]
```

---

## Priority Order

1. **High Priority** (Admin portal core functionality):
   - Game status/featured endpoints (casino-engine)
   - Bonus campaigns CRUD (bonus-engine)
   - Financial reports (money-matrix)

2. **Medium Priority** (Compliance features):
   - AML alerts (compliance-engine)
   - Responsible gaming limits (compliance-engine)

3. **Lower Priority** (Analytics):
   - Revenue reports (analytics-platform)
   - Player reports (analytics-platform)
   - Game reports (analytics-platform)

---

## Testing Checklist

- [ ] Game status update endpoint returns updated game
- [ ] Game featured update endpoint returns updated game
- [ ] Bonus campaigns list with pagination
- [ ] Bonus campaign CRUD operations
- [ ] AML alerts list with filters
- [ ] AML alert status update
- [ ] RG limits get/update for player
- [ ] Financial reports with date range
- [ ] Analytics reports with date range
- [ ] Kong routes properly configured
- [ ] Auth guards applied to all admin endpoints
