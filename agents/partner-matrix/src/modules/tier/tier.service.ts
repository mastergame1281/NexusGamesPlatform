import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTierDto } from './dto/create-tier.dto';
import { UpdateTierDto } from './dto/update-tier.dto';

@Injectable()
export class TierService {
  private readonly logger = new Logger(TierService.name);

  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  /**
   * Create a new affiliate tier
   */
  async create(tenantId: string, createTierDto: CreateTierDto) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Validate unique name within tenant
    const existingName = await this.prisma.affiliateTier.findFirst({
      where: { tenantId, name: createTierDto.name },
    });
    if (existingName) {
      throw new ConflictException(`Tier with name "${createTierDto.name}" already exists in this tenant`);
    }

    // Validate unique level within tenant
    const existingLevel = await this.prisma.affiliateTier.findFirst({
      where: { tenantId, level: createTierDto.level },
    });
    if (existingLevel) {
      throw new ConflictException(`Tier with level ${createTierDto.level} already exists in this tenant`);
    }

    // Handle default tier logic
    if (createTierDto.isDefault) {
      // Unset any existing default tier
      await this.prisma.affiliateTier.updateMany({
        where: { tenantId, isDefault: true },
        data: { isDefault: false },
      });
    }

    const tier = await this.prisma.affiliateTier.create({
      data: {
        tenantId,
        name: createTierDto.name,
        level: createTierDto.level,
        isDefault: createTierDto.isDefault ?? false,
        dealConfig: createTierDto.dealConfig as any,
        promotionCriteria: createTierDto.promotionCriteria as any ?? null,
        isActive: createTierDto.isActive ?? true,
      },
      include: {
        _count: {
          select: { affiliates: true },
        },
      },
    });

    this.logger.log(`Created tier "${tier.name}" (level ${tier.level}) in tenant ${tenantId}`);

    this.eventEmitter.emit('tier.created', {
      tenantId,
      tierId: tier.id,
      tierName: tier.name,
      tierLevel: tier.level,
    });

    return tier;
  }

  /**
   * Find all tiers for a tenant
   */
  async findAll(tenantId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    return this.prisma.affiliateTier.findMany({
      where: { tenantId },
      include: {
        _count: {
          select: { affiliates: true },
        },
      },
      orderBy: { level: 'asc' },
    });
  }

  /**
   * Find a single tier by ID with affiliate count
   */
  async findOne(tenantId: string, id: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const tier = await this.prisma.affiliateTier.findFirst({
      where: { id, tenantId },
      include: {
        _count: {
          select: { affiliates: true },
        },
      },
    });

    if (!tier) {
      throw new NotFoundException('Tier not found');
    }

    return tier;
  }

  /**
   * Update an existing tier
   */
  async update(tenantId: string, id: string, updateTierDto: UpdateTierDto) {
    // Verify tier exists and belongs to tenant
    const existing = await this.findOne(tenantId, id);

    // Validate unique name if changing
    if (updateTierDto.name && updateTierDto.name !== existing.name) {
      const duplicateName = await this.prisma.affiliateTier.findFirst({
        where: { tenantId, name: updateTierDto.name, id: { not: id } },
      });
      if (duplicateName) {
        throw new ConflictException(`Tier with name "${updateTierDto.name}" already exists in this tenant`);
      }
    }

    // Validate unique level if changing
    if (updateTierDto.level !== undefined && updateTierDto.level !== existing.level) {
      const duplicateLevel = await this.prisma.affiliateTier.findFirst({
        where: { tenantId, level: updateTierDto.level, id: { not: id } },
      });
      if (duplicateLevel) {
        throw new ConflictException(`Tier with level ${updateTierDto.level} already exists in this tenant`);
      }
    }

    // Handle default tier logic
    if (updateTierDto.isDefault === true && !existing.isDefault) {
      await this.prisma.affiliateTier.updateMany({
        where: { tenantId, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    // Prevent removing default status if this is the only default
    if (updateTierDto.isDefault === false && existing.isDefault) {
      const otherDefault = await this.prisma.affiliateTier.findFirst({
        where: { tenantId, isDefault: true, id: { not: id } },
      });
      if (!otherDefault) {
        throw new BadRequestException('Cannot remove default status: at least one default tier is required');
      }
    }

    const updateData: any = {};
    if (updateTierDto.name !== undefined) updateData.name = updateTierDto.name;
    if (updateTierDto.level !== undefined) updateData.level = updateTierDto.level;
    if (updateTierDto.isDefault !== undefined) updateData.isDefault = updateTierDto.isDefault;
    if (updateTierDto.dealConfig !== undefined) updateData.dealConfig = updateTierDto.dealConfig;
    if (updateTierDto.promotionCriteria !== undefined) updateData.promotionCriteria = updateTierDto.promotionCriteria;
    if (updateTierDto.isActive !== undefined) updateData.isActive = updateTierDto.isActive;

    const tier = await this.prisma.affiliateTier.update({
      where: { id },
      data: updateData,
      include: {
        _count: {
          select: { affiliates: true },
        },
      },
    });

    this.logger.log(`Updated tier "${tier.name}" in tenant ${tenantId}`);

    this.eventEmitter.emit('tier.updated', {
      tenantId,
      tierId: tier.id,
      tierName: tier.name,
      changes: updateTierDto,
    });

    return tier;
  }

  /**
   * Delete a tier (fails if affiliates are assigned)
   */
  async delete(tenantId: string, id: string) {
    const tier = await this.findOne(tenantId, id);

    // Check if any affiliates are assigned to this tier
    const affiliateCount = await this.prisma.affiliate.count({
      where: { tenantId, tierId: id },
    });

    if (affiliateCount > 0) {
      throw new ConflictException(
        `Cannot delete tier "${tier.name}": ${affiliateCount} affiliate(s) are still assigned. ` +
        `Please reassign them to another tier first.`
      );
    }

    // Prevent deleting the default tier
    if (tier.isDefault) {
      throw new BadRequestException('Cannot delete the default tier. Set another tier as default first.');
    }

    await this.prisma.affiliateTier.delete({
      where: { id },
    });

    this.logger.log(`Deleted tier "${tier.name}" from tenant ${tenantId}`);

    this.eventEmitter.emit('tier.deleted', {
      tenantId,
      tierId: id,
      tierName: tier.name,
    });

    return { success: true, message: `Tier "${tier.name}" has been deleted` };
  }

  /**
   * Activate a tier
   */
  async activate(tenantId: string, id: string) {
    const tier = await this.findOne(tenantId, id);

    if (tier.isActive) {
      return tier;
    }

    const updated = await this.prisma.affiliateTier.update({
      where: { id },
      data: { isActive: true },
      include: {
        _count: {
          select: { affiliates: true },
        },
      },
    });

    this.logger.log(`Activated tier "${tier.name}" in tenant ${tenantId}`);

    this.eventEmitter.emit('tier.activated', {
      tenantId,
      tierId: id,
      tierName: tier.name,
    });

    return updated;
  }

  /**
   * Deactivate a tier
   */
  async deactivate(tenantId: string, id: string) {
    const tier = await this.findOne(tenantId, id);

    if (!tier.isActive) {
      return tier;
    }

    // Prevent deactivating if it's the default tier
    if (tier.isDefault) {
      throw new BadRequestException('Cannot deactivate the default tier. Set another tier as default first.');
    }

    const updated = await this.prisma.affiliateTier.update({
      where: { id },
      data: { isActive: false },
      include: {
        _count: {
          select: { affiliates: true },
        },
      },
    });

    this.logger.log(`Deactivated tier "${tier.name}" in tenant ${tenantId}`);

    this.eventEmitter.emit('tier.deactivated', {
      tenantId,
      tierId: id,
      tierName: tier.name,
    });

    return updated;
  }

  /**
   * Bulk assign affiliates to a tier
   */
  async assignAffiliates(tenantId: string, tierId: string, affiliateIds: string[]) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Verify tier exists and is active
    const tier = await this.findOne(tenantId, tierId);
    if (!tier.isActive) {
      throw new BadRequestException('Cannot assign affiliates to an inactive tier');
    }

    // Verify all affiliates exist and belong to the tenant
    const affiliates = await this.prisma.affiliate.findMany({
      where: {
        id: { in: affiliateIds },
        tenantId,
      },
      select: { id: true },
    });

    const foundIds = affiliates.map(a => a.id);
    const missingIds = affiliateIds.filter(id => !foundIds.includes(id));

    if (missingIds.length > 0) {
      throw new BadRequestException(
        `The following affiliate IDs were not found in this tenant: ${missingIds.join(', ')}`
      );
    }

    // Update all affiliates to the new tier
    const result = await this.prisma.affiliate.updateMany({
      where: {
        id: { in: affiliateIds },
        tenantId,
      },
      data: { tierId },
    });

    this.logger.log(
      `Assigned ${result.count} affiliate(s) to tier "${tier.name}" in tenant ${tenantId}`
    );

    this.eventEmitter.emit('tier.affiliates.assigned', {
      tenantId,
      tierId,
      tierName: tier.name,
      affiliateIds,
      count: result.count,
    });

    return {
      success: true,
      tierId,
      tierName: tier.name,
      assignedCount: result.count,
      affiliateIds,
    };
  }

  /**
   * Get the default tier for a tenant
   */
  async getDefaultTier(tenantId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const tier = await this.prisma.affiliateTier.findFirst({
      where: { tenantId, isDefault: true, isActive: true },
    });

    return tier;
  }

  /**
   * Set a tier as the default
   */
  async setDefault(tenantId: string, id: string) {
    const tier = await this.findOne(tenantId, id);

    if (!tier.isActive) {
      throw new BadRequestException('Cannot set an inactive tier as default');
    }

    // Unset existing default
    await this.prisma.affiliateTier.updateMany({
      where: { tenantId, isDefault: true },
      data: { isDefault: false },
    });

    // Set new default
    const updated = await this.prisma.affiliateTier.update({
      where: { id },
      data: { isDefault: true },
      include: {
        _count: {
          select: { affiliates: true },
        },
      },
    });

    this.logger.log(`Set tier "${tier.name}" as default in tenant ${tenantId}`);

    this.eventEmitter.emit('tier.default.changed', {
      tenantId,
      tierId: id,
      tierName: tier.name,
    });

    return updated;
  }
}
