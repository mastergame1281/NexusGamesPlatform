import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { InjectQueue, Process, Processor } from '@nestjs/bull';
import { Queue, Job } from 'bull';
import { TenantService } from '../tenant/tenant.service';
import { TenantStatus } from '../tenant/entities/tenant.entity';
import { KafkaProducerService } from '../../shared/kafka/kafka-producer.service';

export interface ProvisioningJob {
  tenantId: string;
  steps: string[];
}

export interface ProvisioningResult {
  tenantId: string;
  status: string;
}

@Injectable()
@Processor('provisioning')
export class ProvisioningService {
  private readonly logger = new Logger(ProvisioningService.name);

  constructor(
    private tenantService: TenantService,
    @InjectQueue('provisioning') private provisioningQueue: Queue,
    private kafkaProducer: KafkaProducerService,
  ) {}

  async provisionTenant(tenantId: string): Promise<ProvisioningResult> {
    const tenant = await this.tenantService.findOne(tenantId);

    if (tenant.status !== TenantStatus.PENDING) {
      throw new BadRequestException('Tenant already provisioned or in invalid state');
    }

    await this.provisioningQueue.add('provision', {
      tenantId,
      steps: [
        'CREATE_DATABASE_SCHEMA',
        'CREATE_ADMIN_USER',
        'SETUP_DEFAULT_CONFIG',
        'PROVISION_PAYMENT_GATEWAY',
        'SETUP_GAME_PROVIDERS',
        'CONFIGURE_BONUS_ENGINE',
        'SETUP_AFFILIATE_PROGRAM',
        'GENERATE_API_KEYS',
        'NOTIFY_SERVICES',
      ],
    });

    return { tenantId, status: 'PROVISIONING' };
  }

  @Process('provision')
  async processProvisioning(job: Job<ProvisioningJob>) {
    const { tenantId, steps } = job.data;
    this.logger.log(`Starting provisioning for tenant ${tenantId}`);

    for (const step of steps) {
      try {
        await this.executeProvisioningStep(tenantId, step);
        const progress = ((steps.indexOf(step) + 1) / steps.length) * 100;
        await job.progress(progress);
        this.logger.log(`Completed step ${step} for tenant ${tenantId} (${progress}%)`);
      } catch (error) {
        await this.handleProvisioningError(tenantId, step, error);
        throw error;
      }
    }

    await this.tenantService.activate(tenantId);

    await this.kafkaProducer.emit('tenant.provisioned', {
      tenantId,
      provisionedAt: new Date().toISOString(),
    });

    this.logger.log(`Provisioning completed for tenant ${tenantId}`);
  }

  private async executeProvisioningStep(tenantId: string, step: string) {
    switch (step) {
      case 'CREATE_DATABASE_SCHEMA':
        await this.createTenantSchema(tenantId);
        break;
      case 'CREATE_ADMIN_USER':
        await this.createTenantAdmin(tenantId);
        break;
      case 'SETUP_DEFAULT_CONFIG':
        await this.setupDefaultConfig(tenantId);
        break;
      case 'PROVISION_PAYMENT_GATEWAY':
        await this.setupPaymentGateway(tenantId);
        break;
      case 'SETUP_GAME_PROVIDERS':
        await this.setupGameProviders(tenantId);
        break;
      case 'CONFIGURE_BONUS_ENGINE':
        await this.setupBonusEngine(tenantId);
        break;
      case 'SETUP_AFFILIATE_PROGRAM':
        await this.setupAffiliateProgram(tenantId);
        break;
      case 'GENERATE_API_KEYS':
        await this.generateApiKeys(tenantId);
        break;
      case 'NOTIFY_SERVICES':
        await this.notifyAllServices(tenantId);
        break;
    }
  }

  private async createTenantSchema(tenantId: string) {
    this.logger.log(`Creating database schema for tenant ${tenantId}`);
    // In production: create tenant-specific schema or database partition
  }

  private async createTenantAdmin(tenantId: string) {
    const tenant = await this.tenantService.findOne(tenantId);
    this.logger.log(`Creating admin user for tenant ${tenantId}: ${tenant.ownerEmail}`);

    await this.kafkaProducer.emit('gammatrix-core.user.create', {
      tenantId,
      email: tenant.ownerEmail,
      name: tenant.ownerName,
      role: 'TENANT_ADMIN',
    });
  }

  private async setupDefaultConfig(tenantId: string) {
    this.logger.log(`Setting up default config for tenant ${tenantId}`);
    // Config is already created in TenantService.create()
  }

  private async setupPaymentGateway(tenantId: string) {
    this.logger.log(`Setting up payment gateway for tenant ${tenantId}`);
    await this.kafkaProducer.emit('money-matrix.tenant.setup', { tenantId });
  }

  private async setupGameProviders(tenantId: string) {
    this.logger.log(`Setting up game providers for tenant ${tenantId}`);
    await this.kafkaProducer.emit('casino-engine.tenant.setup', { tenantId });
  }

  private async setupBonusEngine(tenantId: string) {
    this.logger.log(`Setting up bonus engine for tenant ${tenantId}`);
    await this.kafkaProducer.emit('bonus-engine.tenant.setup', { tenantId });
  }

  private async setupAffiliateProgram(tenantId: string) {
    this.logger.log(`Setting up affiliate program for tenant ${tenantId}`);
    await this.kafkaProducer.emit('partner-matrix.tenant.setup', { tenantId });
  }

  private async generateApiKeys(tenantId: string) {
    this.logger.log(`Generating API keys for tenant ${tenantId}`);
    // API keys will be generated via ApiModule
  }

  private async notifyAllServices(tenantId: string) {
    const tenant = await this.tenantService.findOne(tenantId);
    this.logger.log(`Notifying all services about new tenant ${tenantId}`);

    const services = [
      'gammatrix-core',
      'money-matrix',
      'casino-engine',
      'bonus-engine',
      'partner-matrix',
    ];

    for (const service of services) {
      await this.kafkaProducer.emit(`${service}.tenant.created`, {
        tenantId,
        name: tenant.name,
        slug: tenant.slug,
        tier: tenant.tier,
      });
    }
  }

  private async handleProvisioningError(tenantId: string, step: string, error: Error) {
    this.logger.error(`Provisioning failed for tenant ${tenantId} at step ${step}: ${error.message}`);

    await this.kafkaProducer.emit('tenant.provisioning.failed', {
      tenantId,
      step,
      error: error.message,
      failedAt: new Date().toISOString(),
    });
  }

  async getProvisioningStatus(tenantId: string) {
    const jobs = await this.provisioningQueue.getJobs(['active', 'waiting', 'completed', 'failed']);
    const tenantJob = jobs.find(job => job.data.tenantId === tenantId);

    if (!tenantJob) {
      return { status: 'NOT_FOUND' };
    }

    const state = await tenantJob.getState();
    const progress = tenantJob.progress();

    return {
      status: state.toUpperCase(),
      progress,
      tenantId,
    };
  }
}
