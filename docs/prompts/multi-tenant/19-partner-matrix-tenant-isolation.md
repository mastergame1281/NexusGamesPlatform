# Prompt 19: Partner-Matrix Multi-Tenant Isolation

## Context

Partner-matrix currently operates as a **global affiliate network** without tenant isolation. This prompt implements tenant-scoped affiliates where:

1. **Tenant admins** can only see/manage affiliates registered under their tenant
2. **Super admins** can view all affiliates across tenants
3. **Affiliates** are bound to a specific tenant upon registration
4. **Commissions** are calculated within tenant boundaries

## Current State Analysis

### Database Schema (Prisma)
```prisma
model Affiliate {
  id            String @id @default(uuid())
  code          String @unique
  type          AffiliateType
  parentId      String?
  companyName   String
  contactEmail  String
  // MISSING: tenantId field
}

model Commission {
  affiliateId   String
  playerId      String
  // MISSING: tenantId field
}

model CommissionDeal {
  affiliateId   String
  // MISSING: tenantId field
}
```

### Issues
1. No `tenantId` on any entity
2. Affiliate code uniqueness is global (should be per-tenant)
3. Commission calculations span all tenants
4. No tenant context in JWT validation

---

## Implementation Requirements

### Phase 1: Database Schema Changes

#### 1.1 Add tenantId to Affiliate
```prisma
model Affiliate {
  id            String    @id @default(uuid())
  tenantId      String    // ADD: Required tenant binding
  code          String    // Keep - validate uniqueness per tenant in code
  type          AffiliateType @default(AFFILIATE)
  parentId      String?
  parent        Affiliate? @relation("AffiliateHierarchy", fields: [parentId], references: [id])
  children      Affiliate[] @relation("AffiliateHierarchy")

  companyName   String
  contactEmail  String
  kycStatus     KycStatus @default(PENDING)
  status        AffiliateStatus @default(PENDING)

  // ... existing fields

  @@unique([tenantId, code])  // Unique code per tenant
  @@index([tenantId])
  @@index([tenantId, status])
  @@index([tenantId, parentId])
}
```

#### 1.2 Add tenantId to Commission
```prisma
model Commission {
  id              String @id @default(uuid())
  tenantId        String    // ADD
  affiliateId     String
  playerId        String
  period          String
  commissionType  CommissionType
  commissionAmount Decimal
  status          CommissionStatus

  affiliate       Affiliate @relation(fields: [affiliateId], references: [id])

  @@index([tenantId])
  @@index([tenantId, affiliateId])
  @@index([tenantId, status])
  @@index([tenantId, period])
}
```

#### 1.3 Add tenantId to CommissionDeal
```prisma
model CommissionDeal {
  id                String @id @default(uuid())
  tenantId          String    // ADD
  affiliateId       String
  dealType          DealType
  revSharePercentage Decimal?
  cpaAmount         Decimal?

  affiliate         Affiliate @relation(fields: [affiliateId], references: [id])

  @@index([tenantId])
  @@index([tenantId, affiliateId])
}
```

#### 1.4 Add tenantId to Supporting Entities
```prisma
model TrackingClick {
  id            String @id @default(uuid())
  tenantId      String    // ADD
  affiliateId   String
  // ... existing fields

  @@index([tenantId])
  @@index([tenantId, affiliateId])
}

model PlayerAttribution {
  id            String @id @default(uuid())
  tenantId      String    // ADD
  playerId      String @unique
  affiliateId   String
  // ... existing fields

  @@index([tenantId])
  @@index([tenantId, affiliateId])
}

model Payment {
  id            String @id @default(uuid())
  tenantId      String    // ADD
  affiliateId   String
  // ... existing fields

  @@index([tenantId])
  @@index([tenantId, status])
}
```

---

### Phase 2: Service Layer Updates

#### 2.1 AffiliateService with Tenant Isolation
```typescript
// agents/partner-matrix/src/modules/affiliate/affiliate.service.ts

@Injectable()
export class AffiliateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: Logger,
  ) {}

  /**
   * Create affiliate scoped to tenant
   */
  async create(tenantId: string, dto: CreateAffiliateDto): Promise<Affiliate> {
    // Validate parent belongs to same tenant (if provided)
    if (dto.parentId) {
      const parent = await this.prisma.affiliate.findFirst({
        where: { id: dto.parentId, tenantId },
      });
      if (!parent) {
        throw new BadRequestException('Parent affiliate not found in this tenant');
      }
    }

    // Generate unique code for this tenant
    const code = await this.generateUniqueCode(tenantId);

    return this.prisma.affiliate.create({
      data: {
        ...dto,
        tenantId,
        code,
        status: AffiliateStatus.PENDING,
        kycStatus: KycStatus.NOT_SUBMITTED,
      },
    });
  }

  /**
   * Find all affiliates for tenant
   */
  async findAll(tenantId: string, filters?: AffiliateFilters): Promise<PaginatedResult<Affiliate>> {
    const where: Prisma.AffiliateWhereInput = {
      tenantId,  // ALWAYS filter by tenant
    };

    if (filters?.status) {
      where.status = filters.status;
    }

    if (filters?.type) {
      where.type = filters.type;
    }

    if (filters?.search) {
      where.OR = [
        { companyName: { contains: filters.search, mode: 'insensitive' } },
        { contactEmail: { contains: filters.search, mode: 'insensitive' } },
        { code: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.affiliate.findMany({
        where,
        skip: filters?.skip || 0,
        take: filters?.take || 20,
        orderBy: { createdAt: 'desc' },
        include: { parent: true },
      }),
      this.prisma.affiliate.count({ where }),
    ]);

    return { data, total, page: filters?.page || 1, limit: filters?.take || 20 };
  }

  /**
   * Find single affiliate with tenant validation
   */
  async findOne(tenantId: string, id: string): Promise<Affiliate> {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id, tenantId },  // Double-key lookup
      include: { parent: true, deals: true },
    });

    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }

    return affiliate;
  }

  /**
   * Update affiliate with tenant validation
   */
  async update(tenantId: string, id: string, dto: UpdateAffiliateDto): Promise<Affiliate> {
    const affiliate = await this.findOne(tenantId, id);

    // Prevent tenantId modification
    delete (dto as any).tenantId;

    // Validate new parent if changing
    if (dto.parentId && dto.parentId !== affiliate.parentId) {
      const parent = await this.prisma.affiliate.findFirst({
        where: { id: dto.parentId, tenantId },
      });
      if (!parent) {
        throw new BadRequestException('Parent affiliate not found in this tenant');
      }
      // Prevent circular reference
      if (await this.wouldCreateCircularReference(affiliate.id, dto.parentId)) {
        throw new BadRequestException('Cannot set parent: would create circular reference');
      }
    }

    return this.prisma.affiliate.update({
      where: { id },
      data: dto,
    });
  }

  /**
   * Get downline tree within tenant
   */
  async getDownline(tenantId: string, affiliateId: string, depth: number = 3): Promise<AffiliateTree[]> {
    // Verify affiliate belongs to tenant
    await this.findOne(tenantId, affiliateId);

    const buildTree = async (parentId: string, currentDepth: number): Promise<AffiliateTree[]> => {
      if (currentDepth > depth) return [];

      const children = await this.prisma.affiliate.findMany({
        where: { parentId, tenantId },  // Ensure same tenant
        select: {
          id: true,
          code: true,
          companyName: true,
          type: true,
          status: true,
          tierLevel: true,
        },
      });

      return Promise.all(
        children.map(async (child) => ({
          ...child,
          children: await buildTree(child.id, currentDepth + 1),
        })),
      );
    };

    return buildTree(affiliateId, 1);
  }

  /**
   * Generate unique affiliate code within tenant
   */
  private async generateUniqueCode(tenantId: string): Promise<string> {
    let code: string;
    let exists = true;

    while (exists) {
      code = 'AFF' + Math.random().toString(36).substring(2, 8).toUpperCase();
      const existing = await this.prisma.affiliate.findFirst({
        where: { tenantId, code },
      });
      exists = !!existing;
    }

    return code!;
  }
}
```

#### 2.2 CommissionService with Tenant Isolation
```typescript
// agents/partner-matrix/src/modules/commission/commission.service.ts

@Injectable()
export class CommissionService {
  /**
   * Calculate commissions for a tenant's affiliates
   */
  async calculateCommissions(
    tenantId: string,
    period: string,
    affiliateId?: string,
  ): Promise<Commission[]> {
    const where: Prisma.AffiliateWhereInput = { tenantId };
    if (affiliateId) {
      where.id = affiliateId;
    }

    const affiliates = await this.prisma.affiliate.findMany({
      where,
      include: { deals: { where: { isActive: true } } },
    });

    const commissions: Commission[] = [];

    for (const affiliate of affiliates) {
      const activeDeal = affiliate.deals[0];
      if (!activeDeal) continue;

      // Get player activity for this affiliate within same tenant
      const playerActivity = await this.getPlayerActivity(tenantId, affiliate.id, period);

      const commission = await this.calculateForAffiliate(
        tenantId,
        affiliate,
        activeDeal,
        playerActivity,
        period,
      );

      if (commission) {
        commissions.push(commission);
      }
    }

    return commissions;
  }

  /**
   * Get commissions for tenant
   */
  async findAll(tenantId: string, filters?: CommissionFilters): Promise<Commission[]> {
    return this.prisma.commission.findMany({
      where: {
        tenantId,  // ALWAYS filter by tenant
        ...(filters?.affiliateId && { affiliateId: filters.affiliateId }),
        ...(filters?.status && { status: filters.status }),
        ...(filters?.period && { period: filters.period }),
      },
      include: { affiliate: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get player activity within tenant boundaries
   */
  private async getPlayerActivity(
    tenantId: string,
    affiliateId: string,
    period: string,
  ): Promise<PlayerActivity> {
    // Query attributed players for this affiliate within this tenant
    const attributions = await this.prisma.playerAttribution.findMany({
      where: { tenantId, affiliateId },
    });

    const playerIds = attributions.map((a) => a.playerId);

    // Get activity from gammatrix-core (pass tenantId for validation)
    const activity = await this.gammatrixClient.getPlayerActivity({
      tenantId,
      playerIds,
      period,
    });

    return activity;
  }
}
```

---

### Phase 3: Controller Layer Updates

#### 3.1 AffiliateController with Tenant Context
```typescript
// agents/partner-matrix/src/modules/affiliate/affiliate.controller.ts

@Controller('affiliates')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class AffiliateController {
  constructor(private readonly affiliateService: AffiliateService) {}

  /**
   * Extract tenantId from authenticated request
   */
  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }
    return tenantId;
  }

  /**
   * Check if user is super admin
   */
  private isSuperAdmin(req: AuthenticatedRequest): boolean {
    const roles = req.user?.roles || [];
    return roles.includes('SUPER_ADMIN') || roles.includes('super_admin');
  }

  @Post()
  @Roles('admin', 'operator')
  async create(@Req() req: AuthenticatedRequest, @Body() dto: CreateAffiliateDto) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.create(tenantId, dto);
  }

  @Get()
  @Roles('admin', 'operator')
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() filters: AffiliateFiltersDto,
  ) {
    // Super admin can optionally filter by tenant or see all
    if (this.isSuperAdmin(req) && filters.tenantId) {
      return this.affiliateService.findAll(filters.tenantId, filters);
    }

    const tenantId = this.getTenantId(req);
    return this.affiliateService.findAll(tenantId, filters);
  }

  @Get(':id')
  async findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.findOne(tenantId, id);
  }

  @Patch(':id')
  @Roles('admin', 'operator')
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateAffiliateDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.update(tenantId, id, dto);
  }

  @Get(':id/downline')
  async getDownline(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('depth') depth: number = 3,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.getDownline(tenantId, id, depth);
  }

  @Get(':id/commissions')
  async getCommissions(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query() filters: CommissionFiltersDto,
  ) {
    const tenantId = this.getTenantId(req);
    // Verify affiliate belongs to tenant first
    await this.affiliateService.findOne(tenantId, id);
    return this.commissionService.findAll(tenantId, { ...filters, affiliateId: id });
  }
}
```

---

### Phase 4: Auth Flow Updates

#### 4.1 Affiliate Registration with Tenant
```typescript
// agents/partner-matrix/src/modules/auth/auth.service.ts

@Injectable()
export class AuthService {
  async register(dto: RegisterAffiliateDto): Promise<AuthResponse> {
    // Tenant must be provided (from subdomain, header, or explicit)
    if (!dto.tenantId) {
      throw new BadRequestException('Tenant context required for registration');
    }

    // Validate tenant exists and accepts affiliates
    const tenant = await this.validateTenant(dto.tenantId);
    if (!tenant.config.featureFlags.affiliates) {
      throw new BadRequestException('Affiliate program not available for this tenant');
    }

    // Create user in auth-service with tenantId
    const user = await this.authServiceClient.createUser({
      email: dto.email,
      password: dto.password,
      type: 'AFFILIATE',
      tenantId: dto.tenantId,
    });

    // Create affiliate profile in partner-matrix
    const affiliate = await this.affiliateService.create(dto.tenantId, {
      id: user.id,  // Use same ID as auth-service user
      companyName: dto.companyName,
      contactEmail: dto.email,
      contactPhone: dto.contactPhone,
      website: dto.website,
      referralCode: dto.referralCode,
    });

    // Generate tokens
    const tokens = await this.authServiceClient.generateTokens(user);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      affiliate: {
        id: affiliate.id,
        code: affiliate.code,
        companyName: affiliate.companyName,
        type: affiliate.type,
        status: affiliate.status,
      },
    };
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    // Authenticate via auth-service
    const authResponse = await this.authServiceClient.login(dto.email, dto.password);

    // Verify user is affiliate type
    if (authResponse.user.type !== 'AFFILIATE') {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Get affiliate profile (validates tenantId match)
    const affiliate = await this.affiliateService.findOne(
      authResponse.user.tenantId,
      authResponse.user.id,
    );

    return {
      accessToken: authResponse.accessToken,
      refreshToken: authResponse.refreshToken,
      affiliate: {
        id: affiliate.id,
        code: affiliate.code,
        companyName: affiliate.companyName,
        type: affiliate.type,
        status: affiliate.status,
      },
    };
  }
}
```

---

### Phase 5: Migration Strategy

#### 5.1 Database Migration
```sql
-- Step 1: Add tenantId columns (nullable initially)
ALTER TABLE "Affiliate" ADD COLUMN "tenantId" UUID;
ALTER TABLE "Commission" ADD COLUMN "tenantId" UUID;
ALTER TABLE "CommissionDeal" ADD COLUMN "tenantId" UUID;
ALTER TABLE "TrackingClick" ADD COLUMN "tenantId" UUID;
ALTER TABLE "PlayerAttribution" ADD COLUMN "tenantId" UUID;
ALTER TABLE "Payment" ADD COLUMN "tenantId" UUID;

-- Step 2: Backfill with default tenant
UPDATE "Affiliate" SET "tenantId" = 'default-tenant-uuid' WHERE "tenantId" IS NULL;
UPDATE "Commission" SET "tenantId" = (
  SELECT "tenantId" FROM "Affiliate" WHERE "Affiliate"."id" = "Commission"."affiliateId"
) WHERE "tenantId" IS NULL;
-- ... similar for other tables

-- Step 3: Make columns required
ALTER TABLE "Affiliate" ALTER COLUMN "tenantId" SET NOT NULL;
ALTER TABLE "Commission" ALTER COLUMN "tenantId" SET NOT NULL;
-- ... etc

-- Step 4: Add indexes
CREATE INDEX idx_affiliate_tenant ON "Affiliate"("tenantId");
CREATE INDEX idx_affiliate_tenant_status ON "Affiliate"("tenantId", "status");
CREATE INDEX idx_commission_tenant ON "Commission"("tenantId");
CREATE INDEX idx_commission_tenant_affiliate ON "Commission"("tenantId", "affiliateId");
-- ... etc

-- Step 5: Update unique constraints
ALTER TABLE "Affiliate" DROP CONSTRAINT IF EXISTS "Affiliate_code_key";
ALTER TABLE "Affiliate" ADD CONSTRAINT "Affiliate_tenant_code_unique" UNIQUE ("tenantId", "code");
```

---

### Phase 6: Frontend Updates (Affiliate Portal)

#### 6.1 Tenant Context in API
```typescript
// nexus-affilator-portal/services/api.ts

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

class ApiService {
  private getTenantId(): string | null {
    // Option 1: From subdomain
    const hostname = window.location.hostname;
    const match = hostname.match(/^([^.]+)\.affiliate\./);
    if (match) return match[1];

    // Option 2: From localStorage (set during login)
    return localStorage.getItem('tenantId');
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    // Add auth token
    if (this.accessToken) {
      headers['Authorization'] = `Bearer ${this.accessToken}`;
    }

    // Add tenant context header
    const tenantId = this.getTenantId();
    if (tenantId) {
      headers['X-Tenant-ID'] = tenantId;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    return this.handleResponse<T>(response);
  }

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const tenantId = this.getTenantId();
    const response = await this.request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...credentials, tenantId }),
    });

    // Store tenantId from response for future requests
    if (response.affiliate) {
      localStorage.setItem('tenantId', tenantId || 'default');
    }

    this.saveTokens(response.accessToken, response.refreshToken);
    return response;
  }
}
```

---

## Testing Checklist

### Unit Tests
- [ ] AffiliateService.create() assigns correct tenantId
- [ ] AffiliateService.findAll() filters by tenantId
- [ ] AffiliateService.findOne() validates tenantId match
- [ ] AffiliateService.update() prevents tenantId modification
- [ ] CommissionService.calculateCommissions() scopes to tenant
- [ ] Code generation is unique per tenant

### Integration Tests
- [ ] Tenant A affiliate cannot see Tenant B affiliates
- [ ] Commission calculation uses only same-tenant players
- [ ] Parent-child relationships restricted to same tenant
- [ ] Registration creates affiliate with correct tenantId

### Security Tests
- [ ] JWT without tenantId returns 400
- [ ] Cross-tenant affiliate access returns 404
- [ ] Super admin can query any tenant (with filter)
- [ ] Tenant admin cannot query other tenants

---

## Kafka Events

Update all events to include tenantId:

```typescript
// affiliate.registered
{
  affiliateId: string;
  tenantId: string;      // ADD
  code: string;
  email: string;
  referralCode?: string;
  timestamp: string;
}

// commission.calculated
{
  commissionId: string;
  tenantId: string;      // ADD
  affiliateId: string;
  amount: number;
  period: string;
  timestamp: string;
}

// player.attributed
{
  playerId: string;
  tenantId: string;      // ADD
  affiliateId: string;
  source: string;
  timestamp: string;
}
```

---

## Acceptance Criteria

1. **Affiliate Registration:**
   - Affiliate must specify or inherit tenant context
   - Affiliate code is unique within tenant (not globally)
   - Affiliate cannot register in tenant without affiliate feature enabled

2. **Affiliate Management:**
   - Tenant admins see only their tenant's affiliates
   - Super admins see all affiliates (with optional tenant filter)
   - Affiliate hierarchy is constrained to same tenant

3. **Commissions:**
   - Commission calculations use only same-tenant player data
   - Commission reports are tenant-scoped
   - Payment processing is tenant-aware

4. **API Security:**
   - All endpoints require tenant context (except super admin)
   - Cross-tenant access attempts logged and rejected
   - Tenant validation on all CRUD operations
