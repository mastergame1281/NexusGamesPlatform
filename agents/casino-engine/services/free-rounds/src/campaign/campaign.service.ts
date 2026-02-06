import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Campaign } from './campaign.entity';
import { CreateCampaignDto, UpdateCampaignDto, CampaignQueryDto } from './dto/campaign.dto';

@Injectable()
export class CampaignService {
  private readonly logger = new Logger(CampaignService.name);

  constructor(
    @InjectRepository(Campaign)
    private readonly campaignRepo: Repository<Campaign>,
  ) {}

  async create(tenantId: string, dto: CreateCampaignDto): Promise<Campaign> {
    this.logger.log(`Creating campaign "${dto.name}" for tenant ${tenantId}`);

    if (dto.endsAt && new Date(dto.endsAt) <= new Date(dto.startsAt)) {
      throw new BadRequestException('endsAt must be after startsAt');
    }

    const campaign = this.campaignRepo.create({
      ...dto,
      tenantId,
      startsAt: new Date(dto.startsAt),
      endsAt: dto.endsAt ? new Date(dto.endsAt) : undefined,
    });
    return this.campaignRepo.save(campaign);
  }

  async findAll(tenantId: string, query: CampaignQueryDto) {
    const { page = 1, limit = 50, isActive, providerCode } = query;
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (isActive !== undefined) where.isActive = isActive;
    if (providerCode) where.providerCode = providerCode;

    const [campaigns, total] = await this.campaignRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return {
      campaigns,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    };
  }

  async findActive(tenantId: string): Promise<Campaign[]> {
    const now = new Date();
    return this.campaignRepo
      .createQueryBuilder('c')
      .where('c.tenant_id = :tenantId', { tenantId })
      .andWhere('c.is_active = true')
      .andWhere('c.starts_at <= :now', { now })
      .andWhere('(c.ends_at IS NULL OR c.ends_at >= :now)', { now })
      .andWhere('(c.max_allocations IS NULL OR c.allocations_count < c.max_allocations)')
      .orderBy('c.created_at', 'DESC')
      .getMany();
  }

  async findById(tenantId: string, id: string): Promise<Campaign> {
    const campaign = await this.campaignRepo.findOne({
      where: { id, tenantId },
      relations: ['allocations'],
    });
    if (!campaign) {
      throw new NotFoundException(`Campaign with ID ${id} not found`);
    }
    return campaign;
  }

  async update(tenantId: string, id: string, dto: UpdateCampaignDto): Promise<Campaign> {
    this.logger.log(`Updating campaign ${id} for tenant ${tenantId}`);
    const campaign = await this.findById(tenantId, id);

    if (dto.endsAt && campaign.startsAt && new Date(dto.endsAt) <= campaign.startsAt) {
      throw new BadRequestException('endsAt must be after startsAt');
    }

    if (dto.endsAt) {
      (dto as any).endsAt = new Date(dto.endsAt);
    }

    Object.assign(campaign, dto);
    return this.campaignRepo.save(campaign);
  }

  async remove(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    this.logger.log(`Removing campaign ${id} for tenant ${tenantId}`);
    const campaign = await this.campaignRepo.findOne({
      where: { id, tenantId },
    });
    if (!campaign) {
      throw new NotFoundException(`Campaign with ID ${id} not found`);
    }
    if (campaign.allocationsCount > 0) {
      throw new ConflictException('Cannot delete campaign with existing allocations');
    }
    await this.campaignRepo.remove(campaign);
    return { deleted: true };
  }

  async incrementAllocations(campaignId: string): Promise<void> {
    await this.campaignRepo.increment({ id: campaignId }, 'allocationsCount', 1);
  }

  async getStats(tenantId: string, id: string) {
    const campaign = await this.findById(tenantId, id);
    const stats = await this.campaignRepo
      .createQueryBuilder('c')
      .leftJoin('c.allocations', 'a')
      .where('c.id = :id', { id })
      .select([
        'COUNT(a.id) as total_allocations',
        'COUNT(CASE WHEN a.status = \'active\' THEN 1 END) as active_allocations',
        'COUNT(CASE WHEN a.status = \'completed\' THEN 1 END) as completed_allocations',
        'COUNT(CASE WHEN a.status = \'expired\' THEN 1 END) as expired_allocations',
        'COALESCE(SUM(a.rounds_used), 0) as total_rounds_used',
        'COALESCE(SUM(a.total_win), 0) as total_winnings',
      ])
      .getRawOne();

    return {
      campaign: { id: campaign.id, name: campaign.name },
      ...stats,
    };
  }
}
