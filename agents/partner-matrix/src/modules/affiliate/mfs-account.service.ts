import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateMFSAccountDto, UpdateMFSAccountDto } from './dto/mfs-account.dto';
import { validateMFSAccount } from './validators/mfs.validator';
import { v4 as uuidv4 } from 'uuid';

/**
 * MFS Account record stored in affiliate metadata
 */
export interface MFSAccountRecord {
  id: string;
  provider: string;
  accountNumber: string;
  accountName: string;
  accountType: string;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Service for managing MFS (Mobile Financial Services) accounts
 * Supports bKash, Nagad, Rocket, Upay for Bangladesh affiliates
 *
 * MFS accounts are stored in affiliate metadata for flexibility,
 * avoiding schema migrations for this region-specific feature.
 */
@Injectable()
export class MFSAccountService {
  private readonly logger = new Logger(MFSAccountService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Extract MFS accounts array from affiliate metadata
   */
  private getMFSAccounts(metadata: Record<string, any> | null): MFSAccountRecord[] {
    if (!metadata || !Array.isArray(metadata.mfsAccounts)) {
      return [];
    }
    return metadata.mfsAccounts as MFSAccountRecord[];
  }

  /**
   * Get affiliate with validation
   */
  private async getAffiliate(tenantId: string, affiliateId: string) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) {
      throw new NotFoundException(`Affiliate not found: ${affiliateId}`);
    }
    return affiliate;
  }

  /**
   * Create a new MFS account for an affiliate
   */
  async create(tenantId: string, affiliateId: string, dto: CreateMFSAccountDto) {
    // Validate against provider-specific rules
    const validation = validateMFSAccount(dto.provider, dto.accountNumber, dto.accountType);
    if (!validation.valid) {
      throw new BadRequestException(validation.error);
    }

    const affiliate = await this.getAffiliate(tenantId, affiliateId);
    const metadata = (affiliate.metadata || {}) as Record<string, any>;
    const mfsAccounts = this.getMFSAccounts(metadata);

    // Check for duplicate account
    const existing = mfsAccounts.find(
      a => a.provider === dto.provider && a.accountNumber === dto.accountNumber
    );
    if (existing) {
      throw new ConflictException(
        `MFS account ${dto.accountNumber} already exists for ${dto.provider}`
      );
    }

    // First account becomes primary automatically
    const isPrimary = mfsAccounts.length === 0;
    const now = new Date().toISOString();

    const newAccount: MFSAccountRecord = {
      id: uuidv4(),
      provider: dto.provider,
      accountNumber: dto.accountNumber,
      accountName: dto.accountName,
      accountType: dto.accountType,
      isPrimary,
      createdAt: now,
      updatedAt: now,
    };

    mfsAccounts.push(newAccount);
    metadata.mfsAccounts = mfsAccounts;

    await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: { metadata },
    });

    this.logger.log(
      `Created MFS account ${newAccount.id} (${dto.provider}) for affiliate ${affiliateId}`
    );

    return newAccount;
  }

  /**
   * Get all MFS accounts for an affiliate
   */
  async findByAffiliate(tenantId: string, affiliateId: string) {
    const affiliate = await this.getAffiliate(tenantId, affiliateId);
    const metadata = affiliate.metadata as Record<string, any>;
    const mfsAccounts = this.getMFSAccounts(metadata);

    return {
      data: mfsAccounts,
      total: mfsAccounts.length,
    };
  }

  /**
   * Get a specific MFS account by ID
   */
  async findOne(tenantId: string, affiliateId: string, accountId: string) {
    const affiliate = await this.getAffiliate(tenantId, affiliateId);
    const metadata = affiliate.metadata as Record<string, any>;
    const mfsAccounts = this.getMFSAccounts(metadata);

    const account = mfsAccounts.find(a => a.id === accountId);
    if (!account) {
      throw new NotFoundException(`MFS account not found: ${accountId}`);
    }

    return account;
  }

  /**
   * Update an existing MFS account
   */
  async update(
    tenantId: string,
    affiliateId: string,
    accountId: string,
    dto: UpdateMFSAccountDto
  ) {
    const affiliate = await this.getAffiliate(tenantId, affiliateId);
    const metadata = (affiliate.metadata || {}) as Record<string, any>;
    const mfsAccounts = this.getMFSAccounts(metadata);

    const index = mfsAccounts.findIndex(a => a.id === accountId);
    if (index === -1) {
      throw new NotFoundException(`MFS account not found: ${accountId}`);
    }

    const account = mfsAccounts[index];

    // If changing account type, validate against provider rules
    if (dto.accountType && dto.accountType !== account.accountType) {
      const validation = validateMFSAccount(
        account.provider,
        account.accountNumber,
        dto.accountType
      );
      if (!validation.valid) {
        throw new BadRequestException(validation.error);
      }
    }

    // Update fields
    const updatedAccount: MFSAccountRecord = {
      ...account,
      accountName: dto.accountName ?? account.accountName,
      accountType: dto.accountType ?? account.accountType,
      updatedAt: new Date().toISOString(),
    };

    mfsAccounts[index] = updatedAccount;
    metadata.mfsAccounts = mfsAccounts;

    await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: { metadata },
    });

    this.logger.log(`Updated MFS account ${accountId} for affiliate ${affiliateId}`);

    return updatedAccount;
  }

  /**
   * Delete an MFS account
   */
  async delete(tenantId: string, affiliateId: string, accountId: string) {
    const affiliate = await this.getAffiliate(tenantId, affiliateId);
    const metadata = (affiliate.metadata || {}) as Record<string, any>;
    const mfsAccounts = this.getMFSAccounts(metadata);

    const index = mfsAccounts.findIndex(a => a.id === accountId);
    if (index === -1) {
      throw new NotFoundException(`MFS account not found: ${accountId}`);
    }

    const account = mfsAccounts[index];

    // If deleting primary account and others exist, reassign primary
    if (account.isPrimary && mfsAccounts.length > 1) {
      // Find another account to make primary
      const newPrimaryIndex = mfsAccounts.findIndex(a => a.id !== accountId);
      if (newPrimaryIndex !== -1) {
        mfsAccounts[newPrimaryIndex].isPrimary = true;
        mfsAccounts[newPrimaryIndex].updatedAt = new Date().toISOString();
      }
    }

    mfsAccounts.splice(index, 1);
    metadata.mfsAccounts = mfsAccounts;

    await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: { metadata },
    });

    this.logger.log(`Deleted MFS account ${accountId} for affiliate ${affiliateId}`);
  }

  /**
   * Set an MFS account as primary
   */
  async setPrimary(tenantId: string, affiliateId: string, accountId: string) {
    const affiliate = await this.getAffiliate(tenantId, affiliateId);
    const metadata = (affiliate.metadata || {}) as Record<string, any>;
    const mfsAccounts = this.getMFSAccounts(metadata);

    const index = mfsAccounts.findIndex(a => a.id === accountId);
    if (index === -1) {
      throw new NotFoundException(`MFS account not found: ${accountId}`);
    }

    const now = new Date().toISOString();

    // Remove primary flag from all accounts
    mfsAccounts.forEach(account => {
      if (account.isPrimary) {
        account.isPrimary = false;
        account.updatedAt = now;
      }
    });

    // Set new primary
    mfsAccounts[index].isPrimary = true;
    mfsAccounts[index].updatedAt = now;

    metadata.mfsAccounts = mfsAccounts;

    await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: { metadata },
    });

    this.logger.log(
      `Set MFS account ${accountId} as primary for affiliate ${affiliateId}`
    );

    return mfsAccounts[index];
  }

  /**
   * Get the primary MFS account for an affiliate (for payouts)
   */
  async getPrimaryAccount(tenantId: string, affiliateId: string): Promise<MFSAccountRecord | null> {
    const affiliate = await this.getAffiliate(tenantId, affiliateId);
    const metadata = affiliate.metadata as Record<string, any>;
    const mfsAccounts = this.getMFSAccounts(metadata);

    return mfsAccounts.find(a => a.isPrimary) || mfsAccounts[0] || null;
  }
}
