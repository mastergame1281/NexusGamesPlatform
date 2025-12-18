# Prompt 20: Payment Provider Multi-Tenant Configuration

## Context

Currently, payment providers in money-matrix are **global** - shared across all tenants. This prompt implements tenant-specific provider configuration where:

1. **Each tenant** can enable/disable specific payment providers
2. **Each tenant** can configure provider-specific settings (fees, limits, credentials)
3. **Super admins** manage global provider catalog
4. **Tenant admins** configure which providers their tenant uses

## Current State Analysis

### PaymentProvider Entity (Global)
```typescript
@Entity('payment_providers')
export class PaymentProvider {
  id: string;
  code: string;              // 'stripe', 'paypal', etc.
  name: string;
  type: ProviderType;
  status: ProviderStatus;
  config: {                  // GLOBAL config
    apiKey?: string;
    apiSecret?: string;
    webhookSecret?: string;
  };
  supportedCurrencies: string[];
  supportedCountries: string[];
  depositFeePercent: string;
  withdrawalFeePercent: string;
  minDepositAmount: string;
  maxDepositAmount: string;
  // No tenantId - GLOBAL
}
```

### Issues
1. All tenants share same provider credentials
2. No per-tenant fee configuration
3. No per-tenant provider enablement
4. No per-tenant limits customization

---

## Implementation Requirements

### Phase 1: New Entity - TenantPaymentProvider

#### 1.1 Create Tenant Provider Configuration
```typescript
// agents/money-matrix/src/modules/providers/entities/tenant-provider.entity.ts

import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, Index, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { PaymentProvider } from './provider.entity';

export enum TenantProviderStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  PENDING_SETUP = 'PENDING_SETUP',
  SUSPENDED = 'SUSPENDED',
}

@Entity('tenant_payment_providers')
@Index(['tenantId', 'providerId'], { unique: true })
@Index(['tenantId', 'status'])
@Index(['tenantId', 'isDefault'])
export class TenantPaymentProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'provider_id' })
  @Index()
  providerId: string;

  @ManyToOne(() => PaymentProvider)
  @JoinColumn({ name: 'provider_id' })
  provider: PaymentProvider;

  @Column({
    type: 'enum',
    enum: TenantProviderStatus,
    default: TenantProviderStatus.PENDING_SETUP,
  })
  status: TenantProviderStatus;

  @Column({ name: 'is_default', default: false })
  isDefault: boolean;

  // Tenant-specific credentials (encrypted)
  @Column({ type: 'jsonb', name: 'credentials', nullable: true })
  credentials: {
    apiKey?: string;
    apiSecret?: string;
    merchantId?: string;
    webhookSecret?: string;
    publicKey?: string;
    privateKey?: string;
    [key: string]: string | undefined;
  };

  // Tenant-specific fee overrides (null = use global)
  @Column({ type: 'decimal', name: 'deposit_fee_percent', nullable: true })
  depositFeePercent: string | null;

  @Column({ type: 'decimal', name: 'deposit_fee_fixed', nullable: true })
  depositFeeFixed: string | null;

  @Column({ type: 'decimal', name: 'withdrawal_fee_percent', nullable: true })
  withdrawalFeePercent: string | null;

  @Column({ type: 'decimal', name: 'withdrawal_fee_fixed', nullable: true })
  withdrawalFeeFixed: string | null;

  // Tenant-specific limits (null = use global)
  @Column({ type: 'decimal', name: 'min_deposit', nullable: true })
  minDeposit: string | null;

  @Column({ type: 'decimal', name: 'max_deposit', nullable: true })
  maxDeposit: string | null;

  @Column({ type: 'decimal', name: 'min_withdrawal', nullable: true })
  minWithdrawal: string | null;

  @Column({ type: 'decimal', name: 'max_withdrawal', nullable: true })
  maxWithdrawal: string | null;

  @Column({ type: 'decimal', name: 'daily_deposit_limit', nullable: true })
  dailyDepositLimit: string | null;

  @Column({ type: 'decimal', name: 'daily_withdrawal_limit', nullable: true })
  dailyWithdrawalLimit: string | null;

  // Tenant-specific supported currencies (null = use global)
  @Column({ type: 'simple-array', name: 'enabled_currencies', nullable: true })
  enabledCurrencies: string[] | null;

  // Tenant-specific supported countries (null = use global)
  @Column({ type: 'simple-array', name: 'enabled_countries', nullable: true })
  enabledCountries: string[] | null;

  // Tenant-specific payment methods (null = use global)
  @Column({ type: 'simple-array', name: 'enabled_methods', nullable: true })
  enabledMethods: string[] | null;

  // Priority for routing (lower = higher priority)
  @Column({ type: 'int', default: 100 })
  priority: number;

  // Metadata for custom tenant configuration
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'activated_at' })
  activatedAt: Date;
}
```

---

### Phase 2: Service Layer

#### 2.1 TenantProviderService
```typescript
// agents/money-matrix/src/modules/providers/services/tenant-provider.service.ts

import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantPaymentProvider, TenantProviderStatus } from '../entities/tenant-provider.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { EncryptionService } from '../../../common/services/encryption.service';

@Injectable()
export class TenantProviderService {
  constructor(
    @InjectRepository(TenantPaymentProvider)
    private readonly tenantProviderRepo: Repository<TenantPaymentProvider>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    private readonly encryptionService: EncryptionService,
  ) {}

  /**
   * Get all providers configured for a tenant
   */
  async findAll(tenantId: string, filters?: {
    status?: TenantProviderStatus;
    type?: string;
  }): Promise<TenantPaymentProvider[]> {
    const query = this.tenantProviderRepo.createQueryBuilder('tp')
      .leftJoinAndSelect('tp.provider', 'provider')
      .where('tp.tenantId = :tenantId', { tenantId });

    if (filters?.status) {
      query.andWhere('tp.status = :status', { status: filters.status });
    }

    if (filters?.type) {
      query.andWhere('provider.type = :type', { type: filters.type });
    }

    return query.orderBy('tp.priority', 'ASC').getMany();
  }

  /**
   * Get active providers for tenant (for player-facing operations)
   */
  async getActiveProviders(tenantId: string, options?: {
    currency?: string;
    country?: string;
    paymentMethod?: string;
  }): Promise<TenantProviderWithConfig[]> {
    const query = this.tenantProviderRepo.createQueryBuilder('tp')
      .leftJoinAndSelect('tp.provider', 'provider')
      .where('tp.tenantId = :tenantId', { tenantId })
      .andWhere('tp.status = :status', { status: TenantProviderStatus.ACTIVE })
      .andWhere('provider.status = :providerStatus', { providerStatus: 'ACTIVE' });

    const tenantProviders = await query.orderBy('tp.priority', 'ASC').getMany();

    // Filter by options and merge configs
    return tenantProviders
      .filter((tp) => this.matchesOptions(tp, options))
      .map((tp) => this.mergeProviderConfig(tp));
  }

  /**
   * Enable a provider for a tenant
   */
  async enableProvider(
    tenantId: string,
    providerId: string,
    config: EnableProviderDto,
  ): Promise<TenantPaymentProvider> {
    // Verify provider exists globally
    const provider = await this.providerRepo.findOne({ where: { id: providerId } });
    if (!provider) {
      throw new NotFoundException('Provider not found');
    }

    // Check if already configured
    const existing = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId },
    });

    if (existing) {
      throw new ConflictException('Provider already configured for this tenant');
    }

    // Encrypt credentials if provided
    let encryptedCredentials = null;
    if (config.credentials) {
      encryptedCredentials = this.encryptCredentials(config.credentials);
    }

    const tenantProvider = this.tenantProviderRepo.create({
      tenantId,
      providerId,
      status: config.credentials
        ? TenantProviderStatus.ACTIVE
        : TenantProviderStatus.PENDING_SETUP,
      credentials: encryptedCredentials,
      depositFeePercent: config.depositFeePercent,
      depositFeeFixed: config.depositFeeFixed,
      withdrawalFeePercent: config.withdrawalFeePercent,
      withdrawalFeeFixed: config.withdrawalFeeFixed,
      minDeposit: config.minDeposit,
      maxDeposit: config.maxDeposit,
      minWithdrawal: config.minWithdrawal,
      maxWithdrawal: config.maxWithdrawal,
      enabledCurrencies: config.enabledCurrencies,
      enabledCountries: config.enabledCountries,
      enabledMethods: config.enabledMethods,
      priority: config.priority || 100,
      isDefault: config.isDefault || false,
      activatedAt: config.credentials ? new Date() : null,
    });

    // If setting as default, unset other defaults
    if (tenantProvider.isDefault) {
      await this.tenantProviderRepo.update(
        { tenantId, isDefault: true },
        { isDefault: false },
      );
    }

    return this.tenantProviderRepo.save(tenantProvider);
  }

  /**
   * Update tenant provider configuration
   */
  async updateConfig(
    tenantId: string,
    providerId: string,
    updates: UpdateProviderConfigDto,
  ): Promise<TenantPaymentProvider> {
    const tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId },
      relations: ['provider'],
    });

    if (!tenantProvider) {
      throw new NotFoundException('Provider not configured for this tenant');
    }

    // Handle credential updates
    if (updates.credentials) {
      tenantProvider.credentials = this.encryptCredentials(updates.credentials);
      if (tenantProvider.status === TenantProviderStatus.PENDING_SETUP) {
        tenantProvider.status = TenantProviderStatus.ACTIVE;
        tenantProvider.activatedAt = new Date();
      }
    }

    // Handle default flag
    if (updates.isDefault === true) {
      await this.tenantProviderRepo.update(
        { tenantId, isDefault: true },
        { isDefault: false },
      );
    }

    // Apply other updates
    Object.assign(tenantProvider, {
      ...updates,
      credentials: tenantProvider.credentials, // Keep credentials handling separate
    });

    return this.tenantProviderRepo.save(tenantProvider);
  }

  /**
   * Disable a provider for a tenant
   */
  async disableProvider(tenantId: string, providerId: string): Promise<void> {
    const tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId },
    });

    if (!tenantProvider) {
      throw new NotFoundException('Provider not configured for this tenant');
    }

    tenantProvider.status = TenantProviderStatus.INACTIVE;
    await this.tenantProviderRepo.save(tenantProvider);
  }

  /**
   * Remove provider configuration from tenant
   */
  async removeProvider(tenantId: string, providerId: string): Promise<void> {
    const result = await this.tenantProviderRepo.delete({ tenantId, providerId });
    if (result.affected === 0) {
      throw new NotFoundException('Provider not configured for this tenant');
    }
  }

  /**
   * Get provider credentials for processing (decrypted)
   */
  async getProviderCredentials(
    tenantId: string,
    providerId: string,
  ): Promise<Record<string, string>> {
    const tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, providerId, status: TenantProviderStatus.ACTIVE },
    });

    if (!tenantProvider || !tenantProvider.credentials) {
      throw new NotFoundException('Provider credentials not configured');
    }

    return this.decryptCredentials(tenantProvider.credentials);
  }

  /**
   * Merge tenant config with global provider defaults
   */
  private mergeProviderConfig(tp: TenantPaymentProvider): TenantProviderWithConfig {
    const global = tp.provider;

    return {
      id: tp.id,
      providerId: tp.providerId,
      providerCode: global.code,
      providerName: global.name,
      providerType: global.type,
      status: tp.status,
      isDefault: tp.isDefault,
      priority: tp.priority,
      // Use tenant config or fall back to global
      depositFeePercent: tp.depositFeePercent || global.depositFeePercent,
      depositFeeFixed: tp.depositFeeFixed || global.depositFeeFixed,
      withdrawalFeePercent: tp.withdrawalFeePercent || global.withdrawalFeePercent,
      withdrawalFeeFixed: tp.withdrawalFeeFixed || global.withdrawalFeeFixed,
      minDeposit: tp.minDeposit || global.minDepositAmount,
      maxDeposit: tp.maxDeposit || global.maxDepositAmount,
      minWithdrawal: tp.minWithdrawal || global.minWithdrawalAmount,
      maxWithdrawal: tp.maxWithdrawal || global.maxWithdrawalAmount,
      supportedCurrencies: tp.enabledCurrencies || global.supportedCurrencies,
      supportedCountries: tp.enabledCountries || global.supportedCountries,
      supportedMethods: tp.enabledMethods || global.supportedMethods,
    };
  }

  /**
   * Check if provider matches filtering options
   */
  private matchesOptions(
    tp: TenantPaymentProvider,
    options?: { currency?: string; country?: string; paymentMethod?: string },
  ): boolean {
    if (!options) return true;

    const config = this.mergeProviderConfig(tp);

    if (options.currency && !config.supportedCurrencies.includes(options.currency)) {
      return false;
    }

    if (options.country && !config.supportedCountries.includes(options.country)) {
      return false;
    }

    if (options.paymentMethod && !config.supportedMethods.includes(options.paymentMethod)) {
      return false;
    }

    return true;
  }

  private encryptCredentials(credentials: Record<string, string>): Record<string, string> {
    const encrypted: Record<string, string> = {};
    for (const [key, value] of Object.entries(credentials)) {
      encrypted[key] = this.encryptionService.encrypt(value);
    }
    return encrypted;
  }

  private decryptCredentials(credentials: Record<string, string>): Record<string, string> {
    const decrypted: Record<string, string> = {};
    for (const [key, value] of Object.entries(credentials)) {
      decrypted[key] = this.encryptionService.decrypt(value);
    }
    return decrypted;
  }
}
```

---

### Phase 3: Transaction Service Integration

#### 3.1 Update Transaction Service
```typescript
// agents/money-matrix/src/modules/transactions/services/transaction.service.ts

@Injectable()
export class TransactionService {
  constructor(
    private readonly tenantProviderService: TenantProviderService,
    // ... other deps
  ) {}

  /**
   * Create transaction with tenant-specific provider selection
   */
  async createDeposit(tenantId: string, dto: CreateDepositDto): Promise<Transaction> {
    // Get active providers for this tenant
    const availableProviders = await this.tenantProviderService.getActiveProviders(tenantId, {
      currency: dto.currency,
      country: dto.country,
      paymentMethod: dto.paymentMethod,
    });

    if (availableProviders.length === 0) {
      throw new BadRequestException('No payment providers available for this configuration');
    }

    // Select provider (default or by priority)
    const selectedProvider = dto.providerId
      ? availableProviders.find((p) => p.providerId === dto.providerId)
      : availableProviders.find((p) => p.isDefault) || availableProviders[0];

    if (!selectedProvider) {
      throw new BadRequestException('Selected provider not available');
    }

    // Validate amount against tenant limits
    this.validateAmountLimits(dto.amount, selectedProvider, 'deposit');

    // Calculate fees using tenant-specific rates
    const fee = this.calculateFee(dto.amount, selectedProvider, 'deposit');
    const netAmount = new Decimal(dto.amount).minus(fee).toString();

    // Get provider credentials for this tenant
    const credentials = await this.tenantProviderService.getProviderCredentials(
      tenantId,
      selectedProvider.providerId,
    );

    // Create transaction
    const transaction = this.transactionRepo.create({
      tenantId,
      userId: dto.userId,
      type: TransactionType.DEPOSIT,
      amount: dto.amount.toString(),
      currency: dto.currency,
      fee: fee.toString(),
      netAmount,
      paymentMethod: dto.paymentMethod,
      providerId: selectedProvider.providerId,
      status: TransactionStatus.PENDING,
    });

    const saved = await this.transactionRepo.save(transaction);

    // Process with provider using tenant credentials
    await this.processWithProvider(saved, credentials);

    return saved;
  }

  /**
   * Get available payment methods for tenant
   */
  async getAvailablePaymentMethods(
    tenantId: string,
    options?: { currency?: string; country?: string; type?: 'deposit' | 'withdrawal' },
  ): Promise<PaymentMethodInfo[]> {
    const providers = await this.tenantProviderService.getActiveProviders(tenantId, {
      currency: options?.currency,
      country: options?.country,
    });

    // Group by payment method
    const methods = new Map<string, PaymentMethodInfo>();

    for (const provider of providers) {
      for (const method of provider.supportedMethods) {
        if (!methods.has(method)) {
          methods.set(method, {
            code: method,
            name: this.getPaymentMethodName(method),
            providers: [],
            minAmount: provider.minDeposit,
            maxAmount: provider.maxDeposit,
            fee: {
              percent: provider.depositFeePercent,
              fixed: provider.depositFeeFixed,
            },
          });
        }

        const existing = methods.get(method)!;
        existing.providers.push({
          id: provider.providerId,
          name: provider.providerName,
          priority: provider.priority,
        });
      }
    }

    return Array.from(methods.values());
  }

  private calculateFee(
    amount: string | number,
    provider: TenantProviderWithConfig,
    type: 'deposit' | 'withdrawal',
  ): string {
    const amountDecimal = new Decimal(amount);
    const feePercent = type === 'deposit' ? provider.depositFeePercent : provider.withdrawalFeePercent;
    const feeFixed = type === 'deposit' ? provider.depositFeeFixed : provider.withdrawalFeeFixed;

    const percentFee = amountDecimal.mul(feePercent || 0).div(100);
    const fixedFee = new Decimal(feeFixed || 0);

    return percentFee.plus(fixedFee).toFixed(2);
  }

  private validateAmountLimits(
    amount: string | number,
    provider: TenantProviderWithConfig,
    type: 'deposit' | 'withdrawal',
  ): void {
    const amountDecimal = new Decimal(amount);
    const min = type === 'deposit' ? provider.minDeposit : provider.minWithdrawal;
    const max = type === 'deposit' ? provider.maxDeposit : provider.maxWithdrawal;

    if (min && amountDecimal.lt(min)) {
      throw new BadRequestException(`Minimum ${type} amount is ${min}`);
    }

    if (max && amountDecimal.gt(max)) {
      throw new BadRequestException(`Maximum ${type} amount is ${max}`);
    }
  }
}
```

---

### Phase 4: Controller Layer

#### 4.1 Tenant Provider Controller
```typescript
// agents/money-matrix/src/modules/providers/controllers/tenant-provider.controller.ts

@Controller('tenant-providers')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class TenantProviderController {
  constructor(private readonly tenantProviderService: TenantProviderService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }
    return tenantId;
  }

  @Get()
  @Roles('admin', 'finance')
  @ApiOperation({ summary: 'Get all configured providers for tenant' })
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() filters: ProviderFiltersDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.tenantProviderService.findAll(tenantId, filters);
  }

  @Get('available')
  @ApiOperation({ summary: 'Get available payment methods for players' })
  async getAvailableMethods(
    @Req() req: AuthenticatedRequest,
    @Query() options: PaymentMethodOptionsDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.transactionService.getAvailablePaymentMethods(tenantId, options);
  }

  @Post(':providerId/enable')
  @Roles('admin')
  @ApiOperation({ summary: 'Enable a payment provider for tenant' })
  async enableProvider(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
    @Body() config: EnableProviderDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.tenantProviderService.enableProvider(tenantId, providerId, config);
  }

  @Patch(':providerId')
  @Roles('admin')
  @ApiOperation({ summary: 'Update provider configuration' })
  async updateConfig(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
    @Body() updates: UpdateProviderConfigDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.tenantProviderService.updateConfig(tenantId, providerId, updates);
  }

  @Post(':providerId/disable')
  @Roles('admin')
  @ApiOperation({ summary: 'Disable a payment provider' })
  async disableProvider(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.tenantProviderService.disableProvider(tenantId, providerId);
  }

  @Delete(':providerId')
  @Roles('admin')
  @ApiOperation({ summary: 'Remove provider configuration' })
  async removeProvider(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.tenantProviderService.removeProvider(tenantId, providerId);
  }
}
```

---

### Phase 5: Admin Portal Integration

#### 5.1 Payment Providers Page
```typescript
// nexus-admin-portal/src/pages/PaymentProvidersPage.tsx

const PaymentProvidersPage: FC = () => {
  const { tenantId, isSuperAdmin } = useTenantContext();
  const [globalProviders, setGlobalProviders] = useState<PaymentProvider[]>([]);
  const [tenantProviders, setTenantProviders] = useState<TenantProvider[]>([]);

  // Fetch global providers (super admin) or tenant providers (tenant admin)
  useEffect(() => {
    if (isSuperAdmin) {
      fetchGlobalProviders();
    }
    fetchTenantProviders();
  }, [tenantId]);

  const fetchTenantProviders = async () => {
    const data = await adminApiClient.getTenantProviders(tenantId);
    setTenantProviders(data);
  };

  const enableProvider = async (providerId: string, config: ProviderConfig) => {
    await adminApiClient.enableTenantProvider(tenantId, providerId, config);
    fetchTenantProviders();
  };

  const updateProviderConfig = async (providerId: string, updates: Partial<ProviderConfig>) => {
    await adminApiClient.updateTenantProviderConfig(tenantId, providerId, updates);
    fetchTenantProviders();
  };

  return (
    <Box>
      <Typography variant="h4">Payment Providers</Typography>

      {/* Available Global Providers */}
      <Card sx={{ mt: 3 }}>
        <CardContent>
          <Typography variant="h6">Available Providers</Typography>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Provider</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {globalProviders.map((provider) => {
                const tenantConfig = tenantProviders.find(
                  (tp) => tp.providerId === provider.id
                );
                return (
                  <TableRow key={provider.id}>
                    <TableCell>{provider.name}</TableCell>
                    <TableCell>{provider.type}</TableCell>
                    <TableCell>
                      {tenantConfig ? (
                        <Chip
                          label={tenantConfig.status}
                          color={tenantConfig.status === 'ACTIVE' ? 'success' : 'default'}
                        />
                      ) : (
                        <Chip label="Not Configured" color="warning" />
                      )}
                    </TableCell>
                    <TableCell>
                      {tenantConfig ? (
                        <Button onClick={() => openConfigDialog(provider.id, tenantConfig)}>
                          Configure
                        </Button>
                      ) : (
                        <Button onClick={() => openEnableDialog(provider)}>
                          Enable
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Provider Configuration Dialog */}
      <ProviderConfigDialog
        open={configDialogOpen}
        provider={selectedProvider}
        tenantConfig={selectedTenantConfig}
        onSave={updateProviderConfig}
        onClose={() => setConfigDialogOpen(false)}
      />
    </Box>
  );
};
```

#### 5.2 Provider Configuration Dialog
```typescript
// nexus-admin-portal/src/components/ProviderConfigDialog.tsx

const ProviderConfigDialog: FC<Props> = ({ open, provider, tenantConfig, onSave, onClose }) => {
  const [config, setConfig] = useState<ProviderConfig>({
    credentials: {},
    depositFeePercent: tenantConfig?.depositFeePercent || provider?.depositFeePercent,
    depositFeeFixed: tenantConfig?.depositFeeFixed || provider?.depositFeeFixed,
    withdrawalFeePercent: tenantConfig?.withdrawalFeePercent || provider?.withdrawalFeePercent,
    withdrawalFeeFixed: tenantConfig?.withdrawalFeeFixed || provider?.withdrawalFeeFixed,
    minDeposit: tenantConfig?.minDeposit || provider?.minDepositAmount,
    maxDeposit: tenantConfig?.maxDeposit || provider?.maxDepositAmount,
    minWithdrawal: tenantConfig?.minWithdrawal || provider?.minWithdrawalAmount,
    maxWithdrawal: tenantConfig?.maxWithdrawal || provider?.maxWithdrawalAmount,
    enabledCurrencies: tenantConfig?.enabledCurrencies || provider?.supportedCurrencies,
    priority: tenantConfig?.priority || 100,
    isDefault: tenantConfig?.isDefault || false,
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Configure {provider?.name}</DialogTitle>
      <DialogContent>
        <Tabs>
          <Tab label="Credentials" />
          <Tab label="Fees & Limits" />
          <Tab label="Currencies & Countries" />
        </Tabs>

        {/* Credentials Tab */}
        <TabPanel value={0}>
          <TextField
            label="API Key"
            type="password"
            fullWidth
            value={config.credentials.apiKey || ''}
            onChange={(e) => setConfig({
              ...config,
              credentials: { ...config.credentials, apiKey: e.target.value }
            })}
          />
          <TextField
            label="API Secret"
            type="password"
            fullWidth
            value={config.credentials.apiSecret || ''}
            onChange={(e) => setConfig({
              ...config,
              credentials: { ...config.credentials, apiSecret: e.target.value }
            })}
          />
          {/* Provider-specific credential fields */}
        </TabPanel>

        {/* Fees & Limits Tab */}
        <TabPanel value={1}>
          <Grid container spacing={2}>
            <Grid item xs={6}>
              <TextField
                label="Deposit Fee %"
                type="number"
                value={config.depositFeePercent}
                onChange={(e) => setConfig({ ...config, depositFeePercent: e.target.value })}
                helperText={`Global: ${provider?.depositFeePercent}%`}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Deposit Fee Fixed"
                type="number"
                value={config.depositFeeFixed}
                onChange={(e) => setConfig({ ...config, depositFeeFixed: e.target.value })}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Min Deposit"
                type="number"
                value={config.minDeposit}
                onChange={(e) => setConfig({ ...config, minDeposit: e.target.value })}
                helperText={`Global: ${provider?.minDepositAmount}`}
              />
            </Grid>
            <Grid item xs={6}>
              <TextField
                label="Max Deposit"
                type="number"
                value={config.maxDeposit}
                onChange={(e) => setConfig({ ...config, maxDeposit: e.target.value })}
              />
            </Grid>
            {/* Similar for withdrawal fees and limits */}
          </Grid>
        </TabPanel>

        {/* Currencies Tab */}
        <TabPanel value={2}>
          <Autocomplete
            multiple
            options={provider?.supportedCurrencies || []}
            value={config.enabledCurrencies || []}
            onChange={(_, value) => setConfig({ ...config, enabledCurrencies: value })}
            renderInput={(params) => (
              <TextField {...params} label="Enabled Currencies" />
            )}
          />
          {/* Similar for countries */}
        </TabPanel>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={() => onSave(provider.id, config)}>
          Save Configuration
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

---

### Phase 6: Migration

#### 6.1 Database Migration
```sql
-- Create tenant_payment_providers table
CREATE TABLE tenant_payment_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  provider_id UUID NOT NULL REFERENCES payment_providers(id),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING_SETUP',
  is_default BOOLEAN NOT NULL DEFAULT false,
  credentials JSONB,
  deposit_fee_percent DECIMAL(5,2),
  deposit_fee_fixed DECIMAL(10,2),
  withdrawal_fee_percent DECIMAL(5,2),
  withdrawal_fee_fixed DECIMAL(10,2),
  min_deposit DECIMAL(15,2),
  max_deposit DECIMAL(15,2),
  min_withdrawal DECIMAL(15,2),
  max_withdrawal DECIMAL(15,2),
  daily_deposit_limit DECIMAL(15,2),
  daily_withdrawal_limit DECIMAL(15,2),
  enabled_currencies VARCHAR[] DEFAULT NULL,
  enabled_countries VARCHAR[] DEFAULT NULL,
  enabled_methods VARCHAR[] DEFAULT NULL,
  priority INTEGER NOT NULL DEFAULT 100,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  activated_at TIMESTAMP,
  UNIQUE(tenant_id, provider_id)
);

CREATE INDEX idx_tenant_provider_tenant ON tenant_payment_providers(tenant_id);
CREATE INDEX idx_tenant_provider_status ON tenant_payment_providers(tenant_id, status);
CREATE INDEX idx_tenant_provider_default ON tenant_payment_providers(tenant_id, is_default);
```

---

## Acceptance Criteria

1. **Provider Enablement:**
   - Tenant admin can enable global providers for their tenant
   - Provider requires credentials before becoming ACTIVE
   - Each tenant has independent provider configuration

2. **Configuration Override:**
   - Tenant can override fees, limits, currencies
   - Null values fall back to global provider defaults
   - Priority controls provider selection order

3. **Transaction Processing:**
   - Transactions use tenant-specific provider credentials
   - Fee calculation uses tenant-specific rates
   - Amount validation uses tenant-specific limits

4. **Security:**
   - Credentials are encrypted at rest
   - Tenant A cannot access Tenant B's credentials
   - Super admin can view but not use tenant credentials

5. **Admin Portal:**
   - Tenant admins see provider configuration page
   - Can enable/disable providers
   - Can configure fees, limits, credentials
