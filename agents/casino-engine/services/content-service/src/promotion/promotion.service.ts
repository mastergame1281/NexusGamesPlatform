import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Promotion } from './promotion.entity';
import { CreatePromotionDto, UpdatePromotionDto, PromotionQueryDto } from './dto/promotion.dto';

@Injectable()
export class PromotionService {
  private readonly logger = new Logger(PromotionService.name);

  constructor(
    @InjectRepository(Promotion)
    private readonly promotionRepository: Repository<Promotion>,
  ) {}

  async create(tenantId: string, dto: CreatePromotionDto): Promise<Promotion> {
    this.logger.log(`Creating promotion "${dto.title}" for tenant ${tenantId}`);
    const promotion = this.promotionRepository.create({
      ...dto,
      startDate: dto.startDate ? new Date(dto.startDate) : undefined,
      endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      tenantId,
    });
    return this.promotionRepository.save(promotion);
  }

  async findAll(tenantId: string, query: PromotionQueryDto) {
    const { page = 1, limit = 20, promoType, isActive } = query;
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (promoType) where.promoType = promoType;
    if (isActive !== undefined) where.isActive = isActive;

    const [promotions, total] = await this.promotionRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return {
      promotions,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    };
  }

  async findActive(tenantId: string, promoType?: string): Promise<Promotion[]> {
    this.logger.log(`Finding active promotions for tenant ${tenantId}, type=${promoType || 'all'}`);
    const now = new Date();

    const qb = this.promotionRepository
      .createQueryBuilder('promotion')
      .where('promotion.tenant_id = :tenantId', { tenantId })
      .andWhere('promotion.is_active = :isActive', { isActive: true })
      .andWhere('(promotion.start_date IS NULL OR promotion.start_date <= :now)', { now })
      .andWhere('(promotion.end_date IS NULL OR promotion.end_date >= :now)', { now });

    if (promoType) {
      qb.andWhere('promotion.promo_type = :promoType', { promoType });
    }

    qb.orderBy('promotion.created_at', 'DESC');

    return qb.getMany();
  }

  async findById(tenantId: string, id: string): Promise<Promotion> {
    const promotion = await this.promotionRepository.findOne({
      where: { id, tenantId },
    });
    if (!promotion) {
      throw new NotFoundException(`Promotion with ID ${id} not found`);
    }
    return promotion;
  }

  async update(tenantId: string, id: string, dto: UpdatePromotionDto): Promise<Promotion> {
    this.logger.log(`Updating promotion ${id} for tenant ${tenantId}`);
    const promotion = await this.findById(tenantId, id);

    const updateData: any = { ...dto };
    if (dto.startDate) updateData.startDate = new Date(dto.startDate);
    if (dto.endDate) updateData.endDate = new Date(dto.endDate);

    Object.assign(promotion, updateData);
    return this.promotionRepository.save(promotion);
  }

  async remove(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    this.logger.log(`Removing promotion ${id} for tenant ${tenantId}`);
    const promotion = await this.findById(tenantId, id);
    await this.promotionRepository.remove(promotion);
    return { deleted: true };
  }
}
