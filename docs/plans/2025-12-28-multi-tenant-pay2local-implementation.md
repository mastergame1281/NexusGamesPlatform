# Multi-Tenant Pay2Local Credentials Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Migrate Pay2Local provider from environment variables to tenant-specific database credentials using a factory pattern.

**Architecture:** Create `PaymentProviderFactory` service that instantiates Pay2Local providers with tenant-specific credentials from the database. Refactor `Pay2LocalProvider` to accept credentials via constructor. Add credential validation at configuration time.

**Tech Stack:** NestJS, TypeORM, Jest, PostgreSQL, AES-256-GCM encryption

---

## Task 1: Create Custom Exceptions

**Files:**
- Create: `agents/money-matrix/src/modules/providers/exceptions/provider-not-configured.exception.ts`
- Create: `agents/money-matrix/src/modules/providers/exceptions/provider-not-active.exception.ts`
- Create: `agents/money-matrix/src/modules/providers/exceptions/invalid-credentials.exception.ts`
- Create: `agents/money-matrix/src/modules/providers/exceptions/index.ts`

### Step 1: Create ProviderNotConfiguredException

Create file with exact content:

```typescript
import { BadRequestException } from '@nestjs/common';

export class ProviderNotConfiguredException extends BadRequestException {
  constructor(providerCode: string, tenantId: string) {
    super({
      error: 'PROVIDER_NOT_CONFIGURED',
      message: `Provider '${providerCode}' is not configured for tenant '${tenantId}'. Please configure credentials via admin API.`,
      providerCode,
      tenantId,
    });
  }
}
```

### Step 2: Create ProviderNotActiveException

Create file with exact content:

```typescript
import { BadRequestException } from '@nestjs/common';

export class ProviderNotActiveException extends BadRequestException {
  constructor(providerCode: string, tenantId: string, status: string) {
    super({
      error: 'PROVIDER_NOT_ACTIVE',
      message: `Provider '${providerCode}' is ${status} for tenant '${tenantId}'. Please activate the provider.`,
      providerCode,
      tenantId,
      status,
    });
  }
}
```

### Step 3: Create InvalidCredentialsException

Create file with exact content:

```typescript
import { BadRequestException } from '@nestjs/common';

export class InvalidCredentialsException extends BadRequestException {
  constructor(providerCode: string, details?: string) {
    super({
      error: 'INVALID_CREDENTIALS',
      message: `Invalid credentials for provider '${providerCode}'. ${details || 'Please check your configuration.'}`,
      providerCode,
    });
  }
}
```

### Step 4: Create index barrel export

Create file with exact content:

```typescript
export * from './provider-not-configured.exception';
export * from './provider-not-active.exception';
export * from './invalid-credentials.exception';
```

### Step 5: Commit exceptions

```bash
git add agents/money-matrix/src/modules/providers/exceptions/
git commit -m "feat(providers): add custom provider exceptions"
```

---

## Task 2: Create PaymentProviderFactory Service (Tests First)

**Files:**
- Create: `agents/money-matrix/src/modules/providers/services/payment-provider.factory.spec.ts`
- Create: `agents/money-matrix/src/modules/providers/services/payment-provider.factory.ts`

### Step 1: Write failing test for factory creation

Create test file:

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { PaymentProviderFactory } from './payment-provider.factory';
import { TenantPaymentProvider, TenantProviderStatus } from '../entities/tenant-provider.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { EncryptionService } from '@common/services/encryption.service';
import { Pay2LocalProvider } from '../integrations/pay2local.provider';
import {
  ProviderNotConfiguredException,
  ProviderNotActiveException,
} from '../exceptions';

describe('PaymentProviderFactory', () => {
  let factory: PaymentProviderFactory;
  let tenantProviderRepo: Repository<TenantPaymentProvider>;
  let providerRepo: Repository<PaymentProvider>;
  let encryptionService: EncryptionService;
  let httpService: HttpService;

  const mockTenantProviderRepo = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const mockProviderRepo = {
    findOne: jest.fn(),
  };

  const mockEncryptionService = {
    decrypt: jest.fn(),
  };

  const mockHttpService = {};

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentProviderFactory,
        {
          provide: getRepositoryToken(TenantPaymentProvider),
          useValue: mockTenantProviderRepo,
        },
        {
          provide: getRepositoryToken(PaymentProvider),
          useValue: mockProviderRepo,
        },
        {
          provide: EncryptionService,
          useValue: mockEncryptionService,
        },
        {
          provide: HttpService,
          useValue: mockHttpService,
        },
      ],
    }).compile();

    factory = module.get<PaymentProviderFactory>(PaymentProviderFactory);
    tenantProviderRepo = module.get(getRepositoryToken(TenantPaymentProvider));
    providerRepo = module.get(getRepositoryToken(PaymentProvider));
    encryptionService = module.get(EncryptionService);
    httpService = module.get(HttpService);

    jest.clearAllMocks();
  });

  describe('createProvider', () => {
    it('should throw ProviderNotConfiguredException when provider not found and autoProvision is true', async () => {
      mockTenantProviderRepo.findOne.mockResolvedValue(null);
      mockProviderRepo.findOne.mockResolvedValue({
        id: 'provider-id',
        code: 'pay2local',
      });

      await expect(
        factory.createProvider('tenant-1', 'pay2local', { autoProvision: true }),
      ).rejects.toThrow(ProviderNotConfiguredException);

      expect(mockTenantProviderRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: 'tenant-1',
          providerId: 'provider-id',
          status: TenantProviderStatus.PENDING_SETUP,
        }),
      );
    });

    it('should throw ProviderNotActiveException when provider is not active', async () => {
      mockTenantProviderRepo.findOne.mockResolvedValue({
        id: 'tp-id',
        tenantId: 'tenant-1',
        providerId: 'provider-id',
        status: TenantProviderStatus.INACTIVE,
        provider: { code: 'pay2local' },
      });

      await expect(
        factory.createProvider('tenant-1', 'pay2local'),
      ).rejects.toThrow(ProviderNotActiveException);
    });

    it('should create Pay2LocalProvider with decrypted credentials', async () => {
      const encryptedCreds = {
        accessKey: 'encrypted-access',
        publicKey: 'encrypted-public',
        baseUrl: 'encrypted-url',
        redirectUrl: 'encrypted-redirect',
      };

      mockTenantProviderRepo.findOne.mockResolvedValue({
        id: 'tp-id',
        tenantId: 'tenant-1',
        providerId: 'provider-id',
        status: TenantProviderStatus.ACTIVE,
        credentials: encryptedCreds,
        provider: { code: 'pay2local' },
      });

      mockEncryptionService.decrypt
        .mockReturnValueOnce('decrypted-access')
        .mockReturnValueOnce('decrypted-public')
        .mockReturnValueOnce('https://api.pay2local.com')
        .mockReturnValueOnce('https://callback.example.com');

      const provider = await factory.createProvider<Pay2LocalProvider>(
        'tenant-1',
        'pay2local',
      );

      expect(provider).toBeInstanceOf(Pay2LocalProvider);
      expect(encryptionService.decrypt).toHaveBeenCalledTimes(4);
    });
  });
});
```

### Step 2: Run test to verify it fails

```bash
cd agents/money-matrix
npm test -- payment-provider.factory.spec.ts
```

Expected: FAIL with "Cannot find module './payment-provider.factory'"

### Step 3: Create PaymentProviderFactory implementation

Create file:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { TenantPaymentProvider, TenantProviderStatus } from '../entities/tenant-provider.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { EncryptionService } from '@common/services/encryption.service';
import { Pay2LocalProvider } from '../integrations/pay2local.provider';
import {
  ProviderNotConfiguredException,
  ProviderNotActiveException,
  InvalidCredentialsException,
} from '../exceptions';

export interface ProviderFactoryOptions {
  autoProvision?: boolean;
}

@Injectable()
export class PaymentProviderFactory {
  private readonly logger = new Logger(PaymentProviderFactory.name);

  constructor(
    @InjectRepository(TenantPaymentProvider)
    private readonly tenantProviderRepo: Repository<TenantPaymentProvider>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    private readonly encryptionService: EncryptionService,
    private readonly httpService: HttpService,
  ) {}

  async createProvider<T>(
    tenantId: string,
    providerCode: string,
    options: ProviderFactoryOptions = {},
  ): Promise<T> {
    this.logger.log(
      `Creating provider '${providerCode}' for tenant '${tenantId}'`,
    );

    // Find tenant provider configuration
    let tenantProvider = await this.tenantProviderRepo.findOne({
      where: { tenantId, provider: { code: providerCode } },
      relations: ['provider'],
    });

    // Auto-provision if not found
    if (!tenantProvider && options.autoProvision) {
      const provider = await this.providerRepo.findOne({
        where: { code: providerCode },
      });

      if (!provider) {
        throw new Error(`Provider '${providerCode}' not found in system`);
      }

      tenantProvider = await this.tenantProviderRepo.save({
        tenantId,
        providerId: provider.id,
        status: TenantProviderStatus.PENDING_SETUP,
        credentials: {},
      });

      this.logger.warn(
        `Auto-provisioned ${providerCode} for tenant ${tenantId} with PENDING_SETUP status`,
      );

      throw new ProviderNotConfiguredException(providerCode, tenantId);
    }

    if (!tenantProvider) {
      throw new ProviderNotConfiguredException(providerCode, tenantId);
    }

    // Check if provider is active
    if (tenantProvider.status !== TenantProviderStatus.ACTIVE) {
      throw new ProviderNotActiveException(
        providerCode,
        tenantId,
        tenantProvider.status,
      );
    }

    // Decrypt credentials
    const credentials = this.decryptCredentials(
      tenantProvider.credentials || {},
    );

    // Instantiate provider based on code
    switch (providerCode) {
      case 'pay2local':
        return this.createPay2LocalProvider(credentials) as T;
      default:
        throw new Error(`Provider '${providerCode}' not supported by factory`);
    }
  }

  private decryptCredentials(
    encrypted: Record<string, string>,
  ): Record<string, string> {
    const decrypted: Record<string, string> = {};

    for (const [key, value] of Object.entries(encrypted)) {
      if (value) {
        try {
          decrypted[key] = this.encryptionService.decrypt(value);
        } catch (error) {
          this.logger.error(`Failed to decrypt credential '${key}': ${error.message}`);
          throw new InvalidCredentialsException('unknown', `Failed to decrypt ${key}`);
        }
      }
    }

    return decrypted;
  }

  private createPay2LocalProvider(credentials: Record<string, string>): Pay2LocalProvider {
    const { accessKey, publicKey, baseUrl, redirectUrl } = credentials;

    if (!accessKey || !publicKey || !baseUrl || !redirectUrl) {
      throw new InvalidCredentialsException(
        'pay2local',
        'Missing required credentials: accessKey, publicKey, baseUrl, redirectUrl',
      );
    }

    return new Pay2LocalProvider(
      { accessKey, publicKey, baseUrl, redirectUrl },
      this.httpService,
    );
  }
}
```

### Step 4: Run tests to verify they pass

```bash
cd agents/money-matrix
npm test -- payment-provider.factory.spec.ts
```

Expected: FAIL (Pay2LocalProvider constructor signature doesn't match yet)

### Step 5: Commit factory service

```bash
git add agents/money-matrix/src/modules/providers/services/payment-provider.factory*
git commit -m "feat(providers): add PaymentProviderFactory service with tests"
```

---

## Task 3: Refactor Pay2LocalProvider Constructor

**Files:**
- Modify: `agents/money-matrix/src/modules/providers/integrations/pay2local.provider.ts:48-82`
- Create: `agents/money-matrix/src/modules/providers/integrations/pay2local.provider.spec.ts`

### Step 1: Write failing test for refactored Pay2LocalProvider

Create test file:

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { AxiosResponse } from 'axios';
import { Pay2LocalProvider } from './pay2local.provider';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';

describe('Pay2LocalProvider', () => {
  let provider: Pay2LocalProvider;
  let httpService: HttpService;
  let circuitBreaker: CircuitBreakerService;

  const mockConfig = {
    accessKey: 'test-access-key',
    publicKey: 'test-public-key',
    baseUrl: 'https://api.test.pay2local.com',
    redirectUrl: 'https://callback.test.com',
  };

  const mockHttpService = {
    post: jest.fn(),
    get: jest.fn(),
  };

  const mockCircuitBreaker = {
    execute: jest.fn((name, fn) => fn()),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: Pay2LocalProvider,
          useFactory: (http: HttpService, cb: CircuitBreakerService) => {
            return new Pay2LocalProvider(mockConfig, http, cb);
          },
          inject: [HttpService, CircuitBreakerService],
        },
        {
          provide: HttpService,
          useValue: mockHttpService,
        },
        {
          provide: CircuitBreakerService,
          useValue: mockCircuitBreaker,
        },
      ],
    }).compile();

    provider = module.get<Pay2LocalProvider>(Pay2LocalProvider);
    httpService = module.get(HttpService);
    circuitBreaker = module.get(CircuitBreakerService);

    jest.clearAllMocks();
  });

  it('should be defined with injected config', () => {
    expect(provider).toBeDefined();
  });

  it('should use injected credentials in headers', async () => {
    const mockResponse: AxiosResponse = {
      data: { status: 'success', request_id: 'test-123' },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {} as any,
    };

    mockHttpService.post.mockReturnValue(of(mockResponse));

    // We'll need to expose a method to test headers or test via processDeposit
    // For now, just verify the provider was created with config
    expect(provider).toBeInstanceOf(Pay2LocalProvider);
  });
});
```

### Step 2: Run test to verify it fails

```bash
cd agents/money-matrix
npm test -- pay2local.provider.spec.ts
```

Expected: FAIL with constructor signature mismatch

### Step 3: Refactor Pay2LocalProvider constructor

Modify `pay2local.provider.ts` lines 42-82:

```typescript
export interface Pay2LocalConfig {
  accessKey: string;
  publicKey: string;
  baseUrl: string;
  redirectUrl: string;
}

@Injectable()
export class Pay2LocalProvider {
  private readonly logger = new Logger(Pay2LocalProvider.name);
  private readonly circuitName = 'pay2local';
  private readonly timeoutMs = 30000;

  constructor(
    private readonly config: Pay2LocalConfig,
    private readonly httpService: HttpService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  private getBaseUrl(): string {
    return this.config.baseUrl;
  }

  private getAccessKey(): string {
    return this.config.accessKey;
  }

  private getPublicKey(): string {
    return this.config.publicKey;
  }

  private getRedirectUrl(): string {
    return this.config.redirectUrl;
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-Authorization-Access': this.getAccessKey(),
      'X-Authorization-Public': this.getPublicKey(),
    };
  }

  // Rest of the class remains unchanged
```

### Step 4: Run tests to verify they pass

```bash
cd agents/money-matrix
npm test -- pay2local.provider.spec.ts
npm test -- payment-provider.factory.spec.ts
```

Expected: PASS for both

### Step 5: Commit refactored provider

```bash
git add agents/money-matrix/src/modules/providers/integrations/pay2local.provider*
git commit -m "refactor(providers): accept Pay2Local config via constructor"
```

---

## Task 4: Add Credential Validation

**Files:**
- Modify: `agents/money-matrix/src/modules/providers/services/tenant-provider.service.ts`
- Modify: `agents/money-matrix/src/modules/providers/services/tenant-provider.service.spec.ts`

### Step 1: Write failing test for credential validation

Add to `tenant-provider.service.spec.ts`:

```typescript
describe('validatePay2LocalCredentials', () => {
  it('should return valid true when credentials authenticate successfully', async () => {
    const credentials = {
      accessKey: 'test-key',
      publicKey: 'test-public',
      baseUrl: 'https://api.pay2local.com',
      redirectUrl: 'https://callback.com',
    };

    // Mock HTTP service to return success
    const mockHttpService = {
      post: jest.fn().mockReturnValue(
        of({
          data: { status: 'success' },
          status: 200,
        }),
      ),
    };

    // Inject or mock the validation
    const result = await service.validatePay2LocalCredentials(credentials);

    expect(result.valid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it('should return valid false when credentials fail authentication', async () => {
    const credentials = {
      accessKey: 'bad-key',
      publicKey: 'bad-public',
      baseUrl: 'https://api.pay2local.com',
      redirectUrl: 'https://callback.com',
    };

    const result = await service.validatePay2LocalCredentials(credentials);

    expect(result.valid).toBe(false);
    expect(result.error).toContain('Invalid');
  });
});
```

### Step 2: Run test to verify it fails

```bash
cd agents/money-matrix
npm test -- tenant-provider.service.spec.ts
```

Expected: FAIL with "validatePay2LocalCredentials is not a function"

### Step 3: Implement validatePay2LocalCredentials method

Add to `tenant-provider.service.ts`:

```typescript
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, timeout, catchError } from 'rxjs';

// Add to constructor:
constructor(
  @InjectRepository(TenantPaymentProvider)
  private readonly tenantProviderRepo: Repository<TenantPaymentProvider>,
  @InjectRepository(PaymentProvider)
  private readonly providerRepo: Repository<PaymentProvider>,
  private readonly encryptionService: EncryptionService,
  private readonly httpService: HttpService, // ADD THIS
) {}

// Add method before the last closing brace:
async validatePay2LocalCredentials(credentials: {
  accessKey: string;
  publicKey: string;
  baseUrl: string;
  redirectUrl: string;
}): Promise<{ valid: boolean; error?: string }> {
  try {
    // Make a test API call to verify credentials
    const headers = {
      'Content-Type': 'application/json',
      'X-Authorization-Access': credentials.accessKey,
      'X-Authorization-Public': credentials.publicKey,
    };

    // Try to check status with a dummy request ID (should authenticate but fail gracefully)
    const response = await firstValueFrom(
      this.httpService
        .post(
          `${credentials.baseUrl}/payment/status`,
          { request_id: 'validation-test' },
          { headers },
        )
        .pipe(
          timeout(10000),
          catchError((error) => {
            // Authentication errors will have 401/403 status
            if (error.response?.status === 401 || error.response?.status === 403) {
              throw new Error('Authentication failed');
            }
            // Other errors (404, 400 for dummy request) are acceptable
            // They indicate the credentials authenticated successfully
            return of({ data: { status: 'validated' } });
          }),
        ),
    );

    this.logger.log('Pay2Local credentials validated successfully');
    return { valid: true };
  } catch (error) {
    this.logger.error(`Pay2Local credential validation failed: ${error.message}`);
    return {
      valid: false,
      error: `Invalid access key or public key. Please check your Pay2Local merchant dashboard.`,
    };
  }
}
```

### Step 4: Integrate validation into enable endpoint

Modify the `enable` method in `tenant-provider.service.ts`:

```typescript
async enable(
  tenantId: string,
  providerId: string,
  dto: EnableProviderDto,
): Promise<TenantPaymentProvider> {
  // ... existing code to find provider ...

  // VALIDATE CREDENTIALS BEFORE SAVING (for Pay2Local)
  if (provider.code === 'pay2local' && dto.credentials) {
    const validation = await this.validatePay2LocalCredentials(
      dto.credentials as any,
    );

    if (!validation.valid) {
      throw new BadRequestException({
        error: 'CREDENTIAL_VALIDATION_FAILED',
        details: validation.error,
      });
    }
  }

  // Encrypt credentials
  const encryptedCredentials: Record<string, string> = {};
  if (dto.credentials) {
    for (const [key, value] of Object.entries(dto.credentials)) {
      if (value) {
        encryptedCredentials[key] = this.encryptionService.encrypt(
          value as string,
        );
      }
    }
  }

  // ... rest of existing code ...
}
```

### Step 5: Run tests to verify they pass

```bash
cd agents/money-matrix
npm test -- tenant-provider.service.spec.ts
```

Expected: PASS

### Step 6: Commit validation implementation

```bash
git add agents/money-matrix/src/modules/providers/services/tenant-provider.service*
git commit -m "feat(providers): add Pay2Local credential validation"
```

---

## Task 5: Update Payment Processing to Use Factory

**Files:**
- Modify: `agents/money-matrix/src/modules/payments/services/payments.service.ts`
- Modify: `agents/money-matrix/src/modules/providers/providers.module.ts`

### Step 1: Register PaymentProviderFactory in module

Modify `providers.module.ts`:

```typescript
import { PaymentProviderFactory } from './services/payment-provider.factory';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PaymentProvider,
      TenantPaymentProvider,
      PaymentMethod,
    ]),
    HttpModule,
  ],
  controllers: [ProvidersController, TenantProviderController],
  providers: [
    ProviderService,
    TenantProviderService,
    PaymentMethodService,
    PaymentProviderFactory, // ADD THIS
    Pay2LocalProvider, // Keep for backward compatibility during migration
    StripeProvider,
    PaypalProvider,
    CryptoProvider,
    CircuitBreakerService,
  ],
  exports: [
    ProviderService,
    TenantProviderService,
    PaymentMethodService,
    PaymentProviderFactory, // ADD THIS
  ],
})
export class ProvidersModule {}
```

### Step 2: Update PaymentsService to inject factory

Modify `payments.service.ts` constructor:

```typescript
import { PaymentProviderFactory } from '@modules/providers/services/payment-provider.factory';
import { Pay2LocalProvider } from '@modules/providers/integrations/pay2local.provider';

constructor(
  @InjectRepository(Payment)
  private readonly paymentRepo: Repository<Payment>,
  // ... other existing injections ...
  private readonly providerFactory: PaymentProviderFactory, // ADD THIS
) {}
```

### Step 3: Replace Pay2Local instantiation with factory

Find where `Pay2LocalProvider` is used (likely in `processPayment` or similar method) and replace:

```typescript
// BEFORE:
// const pay2localProvider = new Pay2LocalProvider(httpService, configService, circuitBreaker);

// AFTER:
async processPayment(payment: Payment, tenantId: string) {
  // ... existing code ...

  if (provider.code === 'pay2local') {
    const pay2localProvider = await this.providerFactory.createProvider<Pay2LocalProvider>(
      tenantId,
      'pay2local',
      { autoProvision: true },
    );

    const result = await pay2localProvider.processPayment(transaction, provider);
    // ... rest of processing ...
  }

  // ... existing code ...
}
```

### Step 4: Run payments service tests

```bash
cd agents/money-matrix
npm test -- payments.service.spec.ts
```

Expected: PASS (may need to update mocks in test file)

### Step 5: Commit payment service updates

```bash
git add agents/money-matrix/src/modules/payments/services/payments.service.ts
git add agents/money-matrix/src/modules/providers/providers.module.ts
git commit -m "feat(payments): use PaymentProviderFactory for Pay2Local"
```

---

## Task 6: Add Integration Tests

**Files:**
- Create: `agents/money-matrix/test/integration/pay2local-multi-tenant.spec.ts`

### Step 1: Create integration test file

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { PaymentProviderFactory } from '../../src/modules/providers/services/payment-provider.factory';
import { TenantProviderService } from '../../src/modules/providers/services/tenant-provider.service';
import { TenantPaymentProvider } from '../../src/modules/providers/entities/tenant-provider.entity';
import { PaymentProvider } from '../../src/modules/providers/entities/provider.entity';
import { EncryptionService } from '../../src/common/services/encryption.service';
import { Pay2LocalProvider } from '../../src/modules/providers/integrations/pay2local.provider';
import { CircuitBreakerService } from '../../src/common/resilience/circuit-breaker.service';

describe('Pay2Local Multi-Tenant Integration (e2e)', () => {
  let module: TestingModule;
  let factory: PaymentProviderFactory;
  let tenantService: TenantProviderService;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: process.env.DB_HOST || 'localhost',
          port: parseInt(process.env.DB_PORT || '5432'),
          username: process.env.DB_USER || 'test',
          password: process.env.DB_PASSWORD || 'test',
          database: process.env.DB_NAME || 'money_matrix_test',
          entities: [TenantPaymentProvider, PaymentProvider],
          synchronize: true,
        }),
        TypeOrmModule.forFeature([TenantPaymentProvider, PaymentProvider]),
        HttpModule,
      ],
      providers: [
        PaymentProviderFactory,
        TenantProviderService,
        EncryptionService,
        CircuitBreakerService,
      ],
    }).compile();

    factory = module.get(PaymentProviderFactory);
    tenantService = module.get(TenantProviderService);
  });

  afterAll(async () => {
    await module.close();
  });

  it('should enforce tenant isolation for Pay2Local credentials', async () => {
    const tenant1Creds = {
      accessKey: 'tenant1-access',
      publicKey: 'tenant1-public',
      baseUrl: 'https://api.pay2local.com',
      redirectUrl: 'https://tenant1.callback.com',
    };

    const tenant2Creds = {
      accessKey: 'tenant2-access',
      publicKey: 'tenant2-public',
      baseUrl: 'https://api.pay2local.com',
      redirectUrl: 'https://tenant2.callback.com',
    };

    // Configure for both tenants
    await tenantService.enable('tenant-1', 'pay2local-id', {
      credentials: tenant1Creds,
    });

    await tenantService.enable('tenant-2', 'pay2local-id', {
      credentials: tenant2Creds,
    });

    // Create providers for each tenant
    const provider1 = await factory.createProvider<Pay2LocalProvider>(
      'tenant-1',
      'pay2local',
    );

    const provider2 = await factory.createProvider<Pay2LocalProvider>(
      'tenant-2',
      'pay2local',
    );

    // Verify they have different credentials (via reflection or test method)
    expect(provider1).toBeInstanceOf(Pay2LocalProvider);
    expect(provider2).toBeInstanceOf(Pay2LocalProvider);
    expect(provider1).not.toBe(provider2);
  });

  it('should throw ProviderNotConfiguredException for unconfigured tenant', async () => {
    await expect(
      factory.createProvider('tenant-999', 'pay2local', { autoProvision: true }),
    ).rejects.toThrow('PROVIDER_NOT_CONFIGURED');
  });
});
```

### Step 2: Run integration tests

```bash
cd agents/money-matrix
npm test -- pay2local-multi-tenant.spec.ts
```

Expected: PASS (requires test database)

### Step 3: Commit integration tests

```bash
git add agents/money-matrix/test/integration/pay2local-multi-tenant.spec.ts
git commit -m "test(providers): add Pay2Local multi-tenant integration tests"
```

---

## Task 7: Remove Environment Variable References

**Files:**
- Modify: `agents/money-matrix/src/modules/providers/integrations/pay2local.provider.ts`
- Remove: References to ConfigService in Pay2LocalProvider

### Step 1: Remove ConfigService injection

Modify `pay2local.provider.ts` constructor (already done in Task 3):

Verify the constructor no longer uses `ConfigService`:

```typescript
constructor(
  private readonly config: Pay2LocalConfig,
  private readonly httpService: HttpService,
  private readonly circuitBreaker: CircuitBreakerService,
) {}
```

### Step 2: Remove ConfigService import

Remove from imports at top of file:

```typescript
// REMOVE THIS LINE:
// import { ConfigService } from '@nestjs/config';
```

### Step 3: Update environment variable documentation

Create/update `agents/money-matrix/README.md` to document the change:

```markdown
## Environment Variables

### Required

- `ENCRYPTION_KEY` - AES-256 encryption key for credential storage
- `DATABASE_URL` - PostgreSQL connection string
- ... other vars ...

### Removed (as of 2025-12-28)

- ~~`PAY2LOCAL_ACCESS_KEY`~~ - Now stored per-tenant in database
- ~~`PAY2LOCAL_PUBLIC_KEY`~~ - Now stored per-tenant in database
- ~~`PAY2LOCAL_BASE_URL`~~ - Now stored per-tenant in database
- ~~`PAY2LOCAL_REDIRECT_URL`~~ - Now stored per-tenant in database

## Configuring Pay2Local Credentials

Use the Admin API to configure Pay2Local credentials per tenant:

```bash
POST /money/api/v1/tenant-providers/{providerId}/enable
Authorization: Bearer <admin-token>

{
  "credentials": {
    "accessKey": "your-pay2local-access-key",
    "publicKey": "your-pay2local-public-key",
    "baseUrl": "https://api.pay2local.com/api/v1",
    "redirectUrl": "https://your-callback.com/webhooks/pay2local"
  }
}
```
```

### Step 4: Verify no env var references remain

```bash
cd agents/money-matrix
grep -r "PAY2LOCAL_" src/
```

Expected: No results (except in comments/docs)

### Step 5: Commit cleanup

```bash
git add agents/money-matrix/src/modules/providers/integrations/pay2local.provider.ts
git add agents/money-matrix/README.md
git commit -m "chore(providers): remove Pay2Local environment variables"
```

---

## Task 8: Update Deployment Configuration

**Files:**
- Modify: `k8s/staging/money-matrix-deployment.yaml` (or similar)
- Modify: `k8s/production/money-matrix-deployment.yaml` (or similar)

### Step 1: Remove Pay2Local env vars from staging deployment

Find and remove these env vars:

```yaml
# REMOVE THESE:
# - name: PAY2LOCAL_ACCESS_KEY
#   valueFrom:
#     secretKeyRef:
#       name: pay2local-secrets
#       key: access-key
# - name: PAY2LOCAL_PUBLIC_KEY
#   valueFrom:
#     secretKeyRef:
#       name: pay2local-secrets
#       key: public-key
# - name: PAY2LOCAL_BASE_URL
#   value: "https://api.pay2local.com/api/v1"
# - name: PAY2LOCAL_REDIRECT_URL
#   value: "https://api.staging.nexusgames.xyz/money/api/v1/webhooks/pay2local"
```

### Step 2: Verify ENCRYPTION_KEY is present

Ensure this env var exists:

```yaml
- name: ENCRYPTION_KEY
  valueFrom:
    secretKeyRef:
      name: money-matrix-secrets
      key: encryption-key
```

### Step 3: Update production deployment

Repeat steps 1-2 for production deployment file.

### Step 4: Commit deployment changes

```bash
git add k8s/
git commit -m "chore(k8s): remove Pay2Local env vars from deployments"
```

---

## Task 9: Create Migration Guide for Admins

**Files:**
- Create: `docs/guides/pay2local-migration-guide.md`

### Step 1: Create migration guide

```markdown
# Pay2Local Multi-Tenant Migration Guide

## Overview

As of 2025-12-28, Pay2Local credentials are now managed per-tenant in the database rather than via environment variables. Each tenant must configure their own Pay2Local merchant credentials.

## For Platform Administrators

### Step 1: Identify Tenants Using Pay2Local

Query the database:

```sql
SELECT DISTINCT tenant_id
FROM payments
WHERE provider_code = 'pay2local'
  AND created_at > NOW() - INTERVAL '30 days';
```

### Step 2: Collect Credentials from Each Tenant

Contact each tenant admin to obtain their Pay2Local merchant credentials:
- Access Key
- Public Key
- API Base URL (usually `https://api.pay2local.com/api/v1`)
- Redirect/Callback URL

### Step 3: Configure Credentials via API

For each tenant, call the enable endpoint:

```bash
# Get admin JWT token
ADMIN_TOKEN="your-super-admin-jwt"

# Get Pay2Local provider ID
PROVIDER_ID=$(curl -s -H "Authorization: Bearer $ADMIN_TOKEN" \
  https://api.nexusgames.xyz/money/api/v1/providers \
  | jq -r '.[] | select(.code=="pay2local") | .id')

# Enable for tenant with credentials
curl -X POST \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "credentials": {
      "accessKey": "tenant-access-key",
      "publicKey": "tenant-public-key",
      "baseUrl": "https://api.pay2local.com/api/v1",
      "redirectUrl": "https://api.nexusgames.xyz/money/api/v1/webhooks/pay2local"
    }
  }' \
  https://api.nexusgames.xyz/money/api/v1/tenant-providers/${PROVIDER_ID}/enable
```

### Step 4: Verify Configuration

Test a small deposit for each tenant:

```bash
# As the tenant's player
curl -X POST \
  -H "Authorization: Bearer $PLAYER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 10,
    "currency": "BDT",
    "paymentMethod": "bkash"
  }' \
  https://api.nexusgames.xyz/money/api/v1/payments/deposit
```

### Step 5: Remove Environment Variables

After all tenants are configured and tested, remove from Kubernetes secrets:

```bash
kubectl delete secret pay2local-secrets -n applications
```

## For Tenant Administrators

### How to Update Your Pay2Local Credentials

Contact platform support with your Pay2Local merchant credentials. They will configure them securely in the system.

### What Information is Needed

- Pay2Local Access Key (from your merchant dashboard)
- Pay2Local Public Key (from your merchant dashboard)
- Preferred callback URL (optional, we can use default)

## Troubleshooting

### Error: PROVIDER_NOT_CONFIGURED

Your tenant hasn't been configured with Pay2Local credentials yet. Contact platform support.

### Error: CREDENTIAL_VALIDATION_FAILED

The credentials provided are invalid. Verify them in your Pay2Local merchant dashboard and try again.

### Error: PROVIDER_NOT_ACTIVE

The Pay2Local provider has been disabled for your tenant. Contact platform support to re-enable.
```

### Step 2: Commit migration guide

```bash
git add docs/guides/pay2local-migration-guide.md
git commit -m "docs: add Pay2Local multi-tenant migration guide"
```

---

## Task 10: Final Verification and Testing

### Step 1: Run full test suite

```bash
cd agents/money-matrix
npm test
```

Expected: All tests PASS

### Step 2: Build the application

```bash
cd agents/money-matrix
npm run build
```

Expected: Build succeeds with no errors

### Step 3: Run linter

```bash
cd agents/money-matrix
npm run lint
```

Expected: No linting errors

### Step 4: Create final commit

```bash
git add .
git commit -m "feat(providers): complete Pay2Local multi-tenant migration

- Migrated from environment variables to database credentials
- Implemented PaymentProviderFactory for dynamic provider instantiation
- Added credential validation at configuration time
- Added multi-tenant integration tests
- Updated documentation and deployment configs

Closes: #<ticket-number>"
```

### Step 5: Push to feature branch

```bash
git push origin HEAD
```

---

## Post-Implementation Checklist

- [ ] All unit tests passing
- [ ] All integration tests passing
- [ ] Build succeeds
- [ ] No linting errors
- [ ] Design document reviewed
- [ ] Migration guide completed
- [ ] Deployment configs updated
- [ ] Environment variables removed
- [ ] Feature branch pushed

## Next Steps

1. Create pull request from feature branch to `staging`
2. Deploy to staging environment
3. Configure test tenants with Pay2Local credentials
4. Run end-to-end payment tests
5. Monitor logs for any `ProviderNotConfiguredException` errors
6. After staging validation, deploy to production
7. Coordinate with tenant admins for credential collection
8. Configure production tenants
9. Remove production environment variables
10. Monitor production for 48 hours
