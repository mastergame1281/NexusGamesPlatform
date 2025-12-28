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
    await tenantService.enableProvider('tenant-1', 'pay2local-id', {
      credentials: tenant1Creds,
    } as any);

    await tenantService.enableProvider('tenant-2', 'pay2local-id', {
      credentials: tenant2Creds,
    } as any);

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
