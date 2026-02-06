import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Banner } from './banner.entity';
import { CreateBannerDto, UpdateBannerDto, BannerQueryDto } from './dto/banner.dto';

@Injectable()
export class BannerService {
  private readonly logger = new Logger(BannerService.name);

  constructor(
    @InjectRepository(Banner)
    private readonly bannerRepository: Repository<Banner>,
  ) {}

  async create(tenantId: string, dto: CreateBannerDto): Promise<Banner> {
    this.logger.log(`Creating banner "${dto.title}" for tenant ${tenantId}`);
    const banner = this.bannerRepository.create({
      ...dto,
      startDate: dto.startDate ? new Date(dto.startDate) : undefined,
      endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      tenantId,
    });
    return this.bannerRepository.save(banner);
  }

  async findAll(tenantId: string, query: BannerQueryDto) {
    const { page = 1, limit = 20, position, isActive } = query;
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (position) where.position = position;
    if (isActive !== undefined) where.isActive = isActive;

    const [banners, total] = await this.bannerRepository.findAndCount({
      where,
      order: { priority: 'DESC', createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return {
      banners,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    };
  }

  async findActive(tenantId: string, position?: string): Promise<Banner[]> {
    this.logger.log(`Finding active banners for tenant ${tenantId}, position=${position || 'all'}`);
    const now = new Date();

    const qb = this.bannerRepository
      .createQueryBuilder('banner')
      .where('banner.tenant_id = :tenantId', { tenantId })
      .andWhere('banner.is_active = :isActive', { isActive: true })
      .andWhere('(banner.start_date IS NULL OR banner.start_date <= :now)', { now })
      .andWhere('(banner.end_date IS NULL OR banner.end_date >= :now)', { now });

    if (position) {
      qb.andWhere('banner.position = :position', { position });
    }

    qb.orderBy('banner.priority', 'DESC').addOrderBy('banner.created_at', 'DESC');

    return qb.getMany();
  }

  async findById(tenantId: string, id: string): Promise<Banner> {
    const banner = await this.bannerRepository.findOne({
      where: { id, tenantId },
    });
    if (!banner) {
      throw new NotFoundException(`Banner with ID ${id} not found`);
    }
    return banner;
  }

  async update(tenantId: string, id: string, dto: UpdateBannerDto): Promise<Banner> {
    this.logger.log(`Updating banner ${id} for tenant ${tenantId}`);
    const banner = await this.findById(tenantId, id);

    const updateData: any = { ...dto };
    if (dto.startDate) updateData.startDate = new Date(dto.startDate);
    if (dto.endDate) updateData.endDate = new Date(dto.endDate);

    Object.assign(banner, updateData);
    return this.bannerRepository.save(banner);
  }

  async remove(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    this.logger.log(`Removing banner ${id} for tenant ${tenantId}`);
    const banner = await this.findById(tenantId, id);
    await this.bannerRepository.remove(banner);
    return { deleted: true };
  }
}
