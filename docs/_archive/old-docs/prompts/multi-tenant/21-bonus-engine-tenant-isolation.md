# Prompt 21: Bonus Engine Multi-Tenant Isolation Enhancement

## Context

Bonus-engine already has `tenantId` on core entities (Bonus, PlayerBonus, BonusTemplate). This prompt enhances the implementation to ensure **complete tenant isolation** for:

1. **Bonus campaigns** - Tenant can only create/manage their own bonuses
2. **Bonus templates** - Tenant-scoped reusable templates
3. **Player bonuses** - Claims scoped to tenant's bonuses only
4. **Bonus eligibility** - Cross-tenant bonus claims prevented
5. **Admin portal integration** - Tenant-filtered bonus management

## Current State (Partial Implementation)

### Entities with tenantId
```typescript
// Bonus - Has tenantId
@Entity('bonuses')
class Bonus {
  @Column({ type: 'uuid' })
  tenantId: string;  // ✓ EXISTS
}

// PlayerBonus - Has tenantId
@Entity('player_bonuses')
class PlayerBonus {
  @Column({ type: 'uuid' })
  tenantId: string;  // ✓ EXISTS
}

// BonusTemplate - Has tenantId
@Entity('bonus_templates')
class BonusTemplate {
  @Column({ type: 'uuid' })
  tenantId: string;  // ✓ EXISTS
}
```

### Issues to Address
1. Service methods may not consistently require tenantId parameter
2. GraphQL resolvers may not enforce tenant context
3. Kafka event handlers may not validate tenant context
4. Admin portal may not be passing tenant filter consistently

---

## Implementation Requirements

### Phase 1: Service Layer Hardening

#### 1.1 BonusService - Strict Tenant Enforcement
```typescript
// agents/bonus-engine/src/modules/bonus/bonus.service.ts

@Injectable()
export class BonusService {
  constructor(
    @InjectRepository(Bonus)
    private readonly bonusRepo: Repository<Bonus>,
    @InjectRepository(PlayerBonus)
    private readonly playerBonusRepo: Repository<PlayerBonus>,
    private readonly eventEmitter: EventEmitter2,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly logger: Logger,
  ) {}

  /**
   * Create bonus campaign - MUST have tenantId
   */
  async createBonus(tenantId: string, dto: CreateBonusDto): Promise<Bonus> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Validate bonus code uniqueness within tenant
    if (dto.bonusCode) {
      const existingCode = await this.bonusRepo.findOne({
        where: { tenantId, bonusCode: dto.bonusCode },
      });
      if (existingCode) {
        throw new ConflictException('Bonus code already exists for this tenant');
      }
    }

    const bonus = this.bonusRepo.create({
      ...dto,
      tenantId,  // Explicit tenant assignment
      status: dto.status || BonusStatus.DRAFT,
    });

    const saved = await this.bonusRepo.save(bonus);

    // Emit event with tenantId
    this.eventEmitter.emit('bonus.created', {
      bonusId: saved.id,
      tenantId: saved.tenantId,
      type: saved.type,
      name: saved.name,
    });

    return saved;
  }

  /**
   * Find all bonuses - ALWAYS filter by tenant
   */
  async findAll(tenantId: string, filters?: BonusFilters): Promise<Bonus[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const query = this.bonusRepo.createQueryBuilder('bonus')
      .where('bonus.tenantId = :tenantId', { tenantId });  // MANDATORY tenant filter

    if (filters?.status) {
      query.andWhere('bonus.status = :status', { status: filters.status });
    }

    if (filters?.type) {
      query.andWhere('bonus.type = :type', { type: filters.type });
    }

    if (filters?.search) {
      query.andWhere(
        '(bonus.name ILIKE :search OR bonus.bonusCode ILIKE :search)',
        { search: `%${filters.search}%` }
      );
    }

    return query
      .orderBy('bonus.priority', 'DESC')
      .addOrderBy('bonus.createdAt', 'DESC')
      .getMany();
  }

  /**
   * Find one bonus - with tenant validation
   */
  async findOne(tenantId: string, id: string): Promise<Bonus> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const bonus = await this.bonusRepo.findOne({
      where: { id, tenantId },  // Double-key lookup
    });

    if (!bonus) {
      throw new NotFoundException('Bonus not found');
    }

    return bonus;
  }

  /**
   * Update bonus - with tenant validation
   */
  async updateBonus(tenantId: string, id: string, dto: UpdateBonusDto): Promise<Bonus> {
    const bonus = await this.findOne(tenantId, id);

    // Prevent tenant modification
    delete (dto as any).tenantId;

    // Validate new bonus code uniqueness if changing
    if (dto.bonusCode && dto.bonusCode !== bonus.bonusCode) {
      const existingCode = await this.bonusRepo.findOne({
        where: { tenantId, bonusCode: dto.bonusCode },
      });
      if (existingCode && existingCode.id !== id) {
        throw new ConflictException('Bonus code already exists for this tenant');
      }
    }

    Object.assign(bonus, dto);
    const saved = await this.bonusRepo.save(bonus);

    this.eventEmitter.emit('bonus.updated', {
      bonusId: saved.id,
      tenantId: saved.tenantId,
      changes: Object.keys(dto),
    });

    return saved;
  }

  /**
   * Delete bonus - soft delete with tenant validation
   */
  async deleteBonus(tenantId: string, id: string): Promise<void> {
    const bonus = await this.findOne(tenantId, id);

    // Check for active player bonuses
    const activePlayerBonuses = await this.playerBonusRepo.count({
      where: {
        bonusId: id,
        tenantId,
        status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
      },
    });

    if (activePlayerBonuses > 0) {
      throw new BadRequestException(
        `Cannot delete bonus with ${activePlayerBonuses} active player bonuses`
      );
    }

    // Soft delete by setting status
    bonus.status = BonusStatus.DELETED;
    await this.bonusRepo.save(bonus);

    this.eventEmitter.emit('bonus.deleted', {
      bonusId: bonus.id,
      tenantId: bonus.tenantId,
    });
  }

  /**
   * Claim bonus for player - with full tenant validation
   */
  async claimBonus(tenantId: string, dto: ClaimBonusDto): Promise<PlayerBonus> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Validate bonus belongs to tenant
    const bonus = await this.findOne(tenantId, dto.bonusId);

    // Validate bonus is active
    if (bonus.status !== BonusStatus.ACTIVE) {
      throw new BadRequestException('Bonus is not active');
    }

    // Validate bonus is within validity period
    if (bonus.startDate && new Date() < new Date(bonus.startDate)) {
      throw new BadRequestException('Bonus is not yet available');
    }
    if (bonus.endDate && new Date() > new Date(bonus.endDate)) {
      throw new BadRequestException('Bonus has expired');
    }

    // Validate player belongs to same tenant
    const player = await this.gammatrixClient.getPlayer(dto.playerId, tenantId);
    if (!player) {
      throw new NotFoundException('Player not found in this tenant');
    }
    if (player.tenantId !== tenantId) {
      this.logger.warn(`Cross-tenant bonus claim attempt: player ${dto.playerId} (${player.tenantId}) tried to claim bonus from ${tenantId}`);
      throw new ForbiddenException('Player does not belong to this tenant');
    }

    // Check eligibility criteria
    await this.checkEligibility(tenantId, bonus, dto.playerId);

    // Check if player already has this bonus
    const existingClaim = await this.playerBonusRepo.findOne({
      where: {
        tenantId,
        playerId: dto.playerId,
        bonusId: dto.bonusId,
        status: Not(In([PlayerBonusStatus.CANCELLED, PlayerBonusStatus.EXPIRED, PlayerBonusStatus.FORFEITED])),
      },
    });

    if (existingClaim) {
      throw new ConflictException('Player already has this bonus');
    }

    // Calculate bonus amount
    const bonusAmount = this.calculateBonusAmount(bonus, dto.depositAmount);

    // Create player bonus
    const playerBonus = this.playerBonusRepo.create({
      tenantId,  // Explicit tenant assignment
      playerId: dto.playerId,
      bonusId: bonus.id,
      bonusAmount,
      bonusBalance: bonusAmount,
      wageringRequired: bonusAmount * bonus.wageringMultiplier,
      wageringCompleted: 0,
      status: PlayerBonusStatus.ACTIVE,
      activatedAt: new Date(),
      expiresAt: new Date(Date.now() + bonus.validityDays * 24 * 60 * 60 * 1000),
    });

    const saved = await this.playerBonusRepo.save(playerBonus);

    // Emit event
    this.eventEmitter.emit('bonus.claimed', {
      playerBonusId: saved.id,
      tenantId: saved.tenantId,
      playerId: saved.playerId,
      bonusId: saved.bonusId,
      amount: saved.bonusAmount,
    });

    // Credit bonus to player wallet (via money-matrix)
    await this.creditBonusToWallet(tenantId, dto.playerId, bonusAmount, saved.id);

    return saved;
  }

  /**
   * Get player bonuses - tenant-scoped
   */
  async getPlayerBonuses(tenantId: string, playerId: string, filters?: PlayerBonusFilters): Promise<PlayerBonus[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const query = this.playerBonusRepo.createQueryBuilder('pb')
      .leftJoinAndSelect('pb.bonus', 'bonus')
      .where('pb.tenantId = :tenantId', { tenantId })
      .andWhere('pb.playerId = :playerId', { playerId });

    if (filters?.status) {
      query.andWhere('pb.status = :status', { status: filters.status });
    }

    if (filters?.activeOnly) {
      query.andWhere('pb.status IN (:...activeStatuses)', {
        activeStatuses: [PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING],
      });
    }

    return query.orderBy('pb.createdAt', 'DESC').getMany();
  }

  /**
   * Check eligibility with tenant context
   */
  private async checkEligibility(tenantId: string, bonus: Bonus, playerId: string): Promise<void> {
    const criteria = bonus.eligibilityCriteria;
    if (!criteria || Object.keys(criteria).length === 0) {
      return; // No criteria to check
    }

    // Get player data from same tenant
    const player = await this.gammatrixClient.getPlayer(playerId, tenantId);

    // Check VIP tier requirement
    if (criteria.minVipTier) {
      const vipOrder = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND'];
      const playerTierIndex = vipOrder.indexOf(player.vipTier);
      const requiredTierIndex = vipOrder.indexOf(criteria.minVipTier);
      if (playerTierIndex < requiredTierIndex) {
        throw new BadRequestException(`VIP tier ${criteria.minVipTier} required`);
      }
    }

    // Check first deposit requirement
    if (criteria.firstDepositOnly) {
      const depositCount = await this.gammatrixClient.getPlayerDepositCount(playerId, tenantId);
      if (depositCount > 0) {
        throw new BadRequestException('This bonus is only for first deposits');
      }
    }

    // Check country restrictions
    if (criteria.allowedCountries && !criteria.allowedCountries.includes(player.country)) {
      throw new BadRequestException('Bonus not available in your country');
    }

    // Check max claims per player
    if (criteria.maxClaimsPerPlayer) {
      const claimCount = await this.playerBonusRepo.count({
        where: { tenantId, playerId, bonusId: bonus.id },
      });
      if (claimCount >= criteria.maxClaimsPerPlayer) {
        throw new BadRequestException('Maximum claims reached for this bonus');
      }
    }

    // Check deposit amount requirement
    if (criteria.minDeposit) {
      // Will be validated at claim time with actual deposit amount
    }
  }
}
```

---

### Phase 2: BonusTemplateService

```typescript
// agents/bonus-engine/src/modules/bonus/bonus-template.service.ts

@Injectable()
export class BonusTemplateService {
  /**
   * Get templates for tenant
   */
  async findAll(tenantId: string, filters?: TemplateFilters): Promise<BonusTemplate[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const query = this.templateRepo.createQueryBuilder('template')
      .where('template.tenantId = :tenantId', { tenantId });

    if (filters?.category) {
      query.andWhere('template.category = :category', { category: filters.category });
    }

    if (filters?.bonusType) {
      query.andWhere('template.bonusType = :bonusType', { bonusType: filters.bonusType });
    }

    return query.orderBy('template.name', 'ASC').getMany();
  }

  /**
   * Create template from bonus
   */
  async createFromBonus(tenantId: string, bonusId: string, templateName: string): Promise<BonusTemplate> {
    const bonus = await this.bonusService.findOne(tenantId, bonusId);

    const template = this.templateRepo.create({
      tenantId,
      name: templateName,
      category: this.inferCategory(bonus.type),
      bonusType: bonus.type,
      defaultConfig: {
        percentage: bonus.percentage,
        amount: bonus.amount,
        minDeposit: bonus.minDeposit,
        maxBonus: bonus.maxBonus,
        wageringMultiplier: bonus.wageringMultiplier,
        validityDays: bonus.validityDays,
        gameContributions: bonus.gameContributions,
        eligibilityCriteria: bonus.eligibilityCriteria,
      },
    });

    return this.templateRepo.save(template);
  }

  /**
   * Create bonus from template
   */
  async createBonusFromTemplate(
    tenantId: string,
    templateId: string,
    overrides: Partial<CreateBonusDto>,
  ): Promise<Bonus> {
    const template = await this.templateRepo.findOne({
      where: { id: templateId, tenantId },
    });

    if (!template) {
      throw new NotFoundException('Template not found');
    }

    const bonusDto: CreateBonusDto = {
      name: overrides.name || `${template.name} - ${new Date().toISOString().split('T')[0]}`,
      type: template.bonusType,
      ...template.defaultConfig,
      ...overrides,
    };

    return this.bonusService.createBonus(tenantId, bonusDto);
  }
}
```

---

### Phase 3: GraphQL Resolver Updates

#### 3.1 Bonus Resolver with Tenant Context
```typescript
// agents/bonus-engine/src/modules/bonus/resolvers/bonus.resolver.ts

@Resolver(() => Bonus)
export class BonusResolver {
  constructor(
    private readonly bonusService: BonusService,
    private readonly bonusTemplateService: BonusTemplateService,
  ) {}

  /**
   * Extract tenantId from GraphQL context
   */
  private getTenantId(context: GqlContext): string {
    const tenantId = context.req?.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }
    return tenantId;
  }

  @Query(() => [Bonus])
  @UseGuards(GqlAuthGuard, GqlRolesGuard)
  @Roles('admin', 'operator')
  async bonuses(
    @Context() ctx: GqlContext,
    @Args('filters', { nullable: true }) filters?: BonusFiltersInput,
  ): Promise<Bonus[]> {
    const tenantId = this.getTenantId(ctx);
    return this.bonusService.findAll(tenantId, filters);
  }

  @Query(() => Bonus)
  @UseGuards(GqlAuthGuard)
  async bonus(
    @Context() ctx: GqlContext,
    @Args('id') id: string,
  ): Promise<Bonus> {
    const tenantId = this.getTenantId(ctx);
    return this.bonusService.findOne(tenantId, id);
  }

  @Query(() => [Bonus])
  @UseGuards(GqlAuthGuard)
  async activeBonusesForPlayer(
    @Context() ctx: GqlContext,
    @Args('playerId') playerId: string,
  ): Promise<Bonus[]> {
    const tenantId = this.getTenantId(ctx);
    return this.bonusService.getActiveBonusesForPlayer(tenantId, playerId);
  }

  @Mutation(() => Bonus)
  @UseGuards(GqlAuthGuard, GqlRolesGuard)
  @Roles('admin', 'operator')
  async createBonus(
    @Context() ctx: GqlContext,
    @Args('input') input: CreateBonusInput,
  ): Promise<Bonus> {
    const tenantId = this.getTenantId(ctx);
    return this.bonusService.createBonus(tenantId, input);
  }

  @Mutation(() => Bonus)
  @UseGuards(GqlAuthGuard, GqlRolesGuard)
  @Roles('admin', 'operator')
  async updateBonus(
    @Context() ctx: GqlContext,
    @Args('id') id: string,
    @Args('input') input: UpdateBonusInput,
  ): Promise<Bonus> {
    const tenantId = this.getTenantId(ctx);
    return this.bonusService.updateBonus(tenantId, id, input);
  }

  @Mutation(() => Boolean)
  @UseGuards(GqlAuthGuard, GqlRolesGuard)
  @Roles('admin')
  async deleteBonus(
    @Context() ctx: GqlContext,
    @Args('id') id: string,
  ): Promise<boolean> {
    const tenantId = this.getTenantId(ctx);
    await this.bonusService.deleteBonus(tenantId, id);
    return true;
  }

  @Mutation(() => PlayerBonus)
  @UseGuards(GqlAuthGuard)
  async claimBonus(
    @Context() ctx: GqlContext,
    @Args('input') input: ClaimBonusInput,
  ): Promise<PlayerBonus> {
    const tenantId = this.getTenantId(ctx);
    return this.bonusService.claimBonus(tenantId, input);
  }

  @Query(() => [PlayerBonus])
  @UseGuards(GqlAuthGuard)
  async playerBonuses(
    @Context() ctx: GqlContext,
    @Args('playerId') playerId: string,
    @Args('filters', { nullable: true }) filters?: PlayerBonusFiltersInput,
  ): Promise<PlayerBonus[]> {
    const tenantId = this.getTenantId(ctx);
    return this.bonusService.getPlayerBonuses(tenantId, playerId, filters);
  }

  @Query(() => [BonusTemplate])
  @UseGuards(GqlAuthGuard, GqlRolesGuard)
  @Roles('admin', 'operator')
  async bonusTemplates(
    @Context() ctx: GqlContext,
    @Args('filters', { nullable: true }) filters?: TemplateFiltersInput,
  ): Promise<BonusTemplate[]> {
    const tenantId = this.getTenantId(ctx);
    return this.bonusTemplateService.findAll(tenantId, filters);
  }
}
```

---

### Phase 4: Kafka Event Handlers

#### 4.1 Player Registration Handler
```typescript
// agents/bonus-engine/src/modules/bonus/handlers/player-events.handler.ts

@Controller()
export class PlayerEventsHandler {
  constructor(
    private readonly bonusService: BonusService,
  ) {}

  @EventPattern('player.registered')
  async handlePlayerRegistered(data: PlayerRegisteredEvent) {
    const { playerId, tenantId, affiliateCode } = data;

    if (!tenantId) {
      this.logger.warn(`Player registered event missing tenantId: ${playerId}`);
      return;
    }

    try {
      // Find welcome bonuses for this tenant
      const welcomeBonuses = await this.bonusService.findAll(tenantId, {
        type: BonusType.WELCOME,
        status: BonusStatus.ACTIVE,
      });

      // Auto-assign welcome bonus if configured
      for (const bonus of welcomeBonuses) {
        if (bonus.autoAssign) {
          try {
            await this.bonusService.claimBonus(tenantId, {
              playerId,
              bonusId: bonus.id,
            });
            this.logger.log(`Auto-assigned welcome bonus ${bonus.id} to player ${playerId} (tenant: ${tenantId})`);
          } catch (error) {
            this.logger.warn(`Failed to auto-assign welcome bonus: ${error.message}`);
          }
        }
      }
    } catch (error) {
      this.logger.error(`Error processing player.registered: ${error.message}`);
    }
  }

  @EventPattern('player.deposited')
  async handlePlayerDeposit(data: PlayerDepositedEvent) {
    const { playerId, tenantId, amount, transactionId, isFirstDeposit } = data;

    if (!tenantId) {
      this.logger.warn(`Player deposit event missing tenantId: ${playerId}`);
      return;
    }

    try {
      // Find deposit bonuses for this tenant
      const depositBonuses = await this.bonusService.findAll(tenantId, {
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
      });

      for (const bonus of depositBonuses) {
        // Check if first deposit required
        if (bonus.eligibilityCriteria?.firstDepositOnly && !isFirstDeposit) {
          continue;
        }

        // Check minimum deposit
        if (bonus.minDeposit && amount < bonus.minDeposit) {
          continue;
        }

        // Check if player has pending claim for this bonus
        const pendingClaim = await this.bonusService.getPendingDepositClaim(
          tenantId,
          playerId,
          bonus.id,
        );

        if (pendingClaim) {
          // Activate the bonus
          await this.bonusService.activateDepositBonus(
            tenantId,
            pendingClaim.id,
            amount,
          );
          this.logger.log(`Activated deposit bonus ${bonus.id} for player ${playerId} (tenant: ${tenantId})`);
        }
      }
    } catch (error) {
      this.logger.error(`Error processing player.deposited: ${error.message}`);
    }
  }
}
```

---

### Phase 5: Admin Portal Integration

#### 5.1 BonusesPage with Tenant Filter
```typescript
// nexus-admin-portal/src/pages/BonusesPage.tsx

const BonusesPage: FC = () => {
  const { tenantId, isSuperAdmin, withTenantFilter } = useTenantContext();
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // GraphQL query with tenant context
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['bonuses', statusFilter, tenantId],
    queryFn: async () => {
      const response = await adminApiClient.getBonusCampaigns({
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        // tenantId is automatically included via JWT in the request
      });
      return response;
    },
    enabled: !!tenantId || isSuperAdmin,
  });

  const createBonusMutation = useMutation({
    mutationFn: async (bonusData: CreateBonusInput) => {
      return adminApiClient.createBonusCampaign(bonusData);
    },
    onSuccess: () => {
      refetch();
      toast.success('Bonus campaign created');
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      return adminApiClient.updateBonusCampaignStatus(id, status);
    },
    onSuccess: () => {
      refetch();
      toast.success('Bonus status updated');
    },
  });

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Bonus Campaigns</Typography>
        <Box display="flex" gap={2}>
          {tenantId && (
            <Chip label={`Tenant: ${tenantId}`} color="primary" variant="outlined" />
          )}
          {isSuperAdmin && !tenantId && (
            <Chip label="All Tenants" color="secondary" variant="outlined" />
          )}
          <PermissionGate permission="bonuses:create">
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setCreateDialogOpen(true)}
            >
              New Campaign
            </Button>
          </PermissionGate>
        </Box>
      </Box>

      {/* Status Filter */}
      <Box mb={3}>
        <ToggleButtonGroup
          value={statusFilter}
          exclusive
          onChange={(_, value) => value && setStatusFilter(value)}
        >
          <ToggleButton value="ALL">All</ToggleButton>
          <ToggleButton value="ACTIVE">Active</ToggleButton>
          <ToggleButton value="DRAFT">Draft</ToggleButton>
          <ToggleButton value="INACTIVE">Inactive</ToggleButton>
          <ToggleButton value="EXPIRED">Expired</ToggleButton>
        </ToggleButtonGroup>
      </Box>

      {/* Bonuses Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Amount/Percentage</TableCell>
              <TableCell>Wagering</TableCell>
              <TableCell>Claims</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.map((bonus) => (
              <TableRow key={bonus.id}>
                <TableCell>
                  <Typography fontWeight="bold">{bonus.name}</Typography>
                  {bonus.bonusCode && (
                    <Typography variant="caption" color="text.secondary">
                      Code: {bonus.bonusCode}
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  <Chip label={bonus.type} size="small" />
                </TableCell>
                <TableCell>
                  <Chip
                    label={bonus.status}
                    size="small"
                    color={getStatusColor(bonus.status)}
                  />
                </TableCell>
                <TableCell>
                  {bonus.percentage ? `${bonus.percentage}%` : formatCurrency(bonus.amount)}
                  {bonus.maxBonus && ` (max ${formatCurrency(bonus.maxBonus)})`}
                </TableCell>
                <TableCell>{bonus.wageringMultiplier}x</TableCell>
                <TableCell>{bonus.claimCount || 0}</TableCell>
                <TableCell>
                  <PermissionGate permission="bonuses:edit">
                    <IconButton onClick={() => handleEdit(bonus)}>
                      <EditIcon />
                    </IconButton>
                  </PermissionGate>
                  <PermissionGate permission="bonuses:approve">
                    {bonus.status === 'DRAFT' && (
                      <IconButton
                        color="success"
                        onClick={() => updateStatusMutation.mutate({ id: bonus.id, status: 'ACTIVE' })}
                      >
                        <CheckIcon />
                      </IconButton>
                    )}
                    {bonus.status === 'ACTIVE' && (
                      <IconButton
                        color="warning"
                        onClick={() => updateStatusMutation.mutate({ id: bonus.id, status: 'INACTIVE' })}
                      >
                        <PauseIcon />
                      </IconButton>
                    )}
                  </PermissionGate>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Create/Edit Dialog */}
      <BonusCampaignDialog
        open={createDialogOpen || !!editBonus}
        bonus={editBonus}
        onClose={() => {
          setCreateDialogOpen(false);
          setEditBonus(null);
        }}
        onSave={(data) => {
          if (editBonus) {
            // Update existing
            adminApiClient.updateBonusCampaign(editBonus.id, data).then(() => {
              refetch();
              setEditBonus(null);
            });
          } else {
            // Create new
            createBonusMutation.mutate(data);
            setCreateDialogOpen(false);
          }
        }}
      />
    </Box>
  );
};
```

---

### Phase 6: API Client Updates

#### 6.1 GraphQL Queries with Tenant Context
```typescript
// nexus-admin-portal/src/services/apiClient.ts

class AdminApiClient {
  /**
   * Get bonus campaigns - tenantId from JWT automatically included
   */
  async getBonusCampaigns(filters?: { status?: string; type?: string }): Promise<Bonus[]> {
    const query = `
      query GetBonuses($filters: BonusFiltersInput) {
        bonuses(filters: $filters) {
          id
          name
          type
          status
          amount
          percentage
          maxBonus
          minDeposit
          wageringMultiplier
          validityDays
          bonusCode
          startDate
          endDate
          eligibilityCriteria
          gameContributions
          claimCount
          createdAt
          updatedAt
        }
      }
    `;

    const response = await this.graphqlRequest(query, { filters });
    return response.bonuses;
  }

  /**
   * Create bonus campaign
   */
  async createBonusCampaign(input: CreateBonusInput): Promise<Bonus> {
    const mutation = `
      mutation CreateBonus($input: CreateBonusInput!) {
        createBonus(input: $input) {
          id
          name
          type
          status
        }
      }
    `;

    const response = await this.graphqlRequest(mutation, { input });
    return response.createBonus;
  }

  /**
   * Update bonus campaign status
   */
  async updateBonusCampaignStatus(id: string, status: string): Promise<Bonus> {
    const mutation = `
      mutation UpdateBonus($id: ID!, $input: UpdateBonusInput!) {
        updateBonus(id: $id, input: $input) {
          id
          status
        }
      }
    `;

    const response = await this.graphqlRequest(mutation, {
      id,
      input: { status },
    });
    return response.updateBonus;
  }

  private async graphqlRequest(query: string, variables: any): Promise<any> {
    const response = await this.client.post('/bonus/graphql', {
      query,
      variables,
    });

    if (response.data.errors) {
      throw new Error(response.data.errors[0].message);
    }

    return response.data.data;
  }
}
```

---

## Testing Checklist

### Unit Tests
- [ ] BonusService.createBonus() requires tenantId
- [ ] BonusService.findAll() filters by tenantId
- [ ] BonusService.claimBonus() validates player tenant match
- [ ] Cross-tenant bonus claim throws ForbiddenException
- [ ] Bonus code uniqueness is per-tenant

### Integration Tests
- [ ] Tenant A admin cannot see Tenant B bonuses
- [ ] Player from Tenant A cannot claim Tenant B bonus
- [ ] GraphQL queries enforce tenant context
- [ ] Kafka handlers validate tenantId in events

### Security Tests
- [ ] JWT without tenantId returns 400
- [ ] Cross-tenant access logged as warning
- [ ] Super admin can query any tenant (with explicit filter)

---

## Acceptance Criteria

1. **Bonus Campaigns:**
   - Each tenant has independent bonus campaigns
   - Bonus codes are unique per tenant (not globally)
   - Admin portal shows only tenant's bonuses

2. **Bonus Claims:**
   - Player can only claim bonuses from their tenant
   - Cross-tenant claims are blocked and logged
   - Eligibility criteria validated per tenant

3. **Templates:**
   - Templates are tenant-scoped
   - Templates can create bonuses within same tenant

4. **Events:**
   - All Kafka events include tenantId
   - Event handlers validate tenant context
   - Auto-assignment respects tenant boundaries
