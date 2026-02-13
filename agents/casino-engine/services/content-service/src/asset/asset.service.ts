import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Asset } from './asset.entity';
import { CreateAssetDto, UpdateAssetDto, AssetQueryDto } from './dto/asset.dto';

@Injectable()
export class AssetService {
  private readonly logger = new Logger(AssetService.name);

  constructor(
    @InjectRepository(Asset)
    private readonly assetRepository: Repository<Asset>,
  ) {}

  async create(tenantId: string, dto: CreateAssetDto): Promise<Asset> {
    this.logger.log(`Creating asset "${dto.filename}" for tenant ${tenantId}`);
    const asset = this.assetRepository.create({
      ...dto,
      tenantId,
    });
    return this.assetRepository.save(asset);
  }

  async findAll(tenantId: string, query: AssetQueryDto) {
    const { page = 1, limit = 20, category, mimeType } = query;
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (category) where.category = category;
    if (mimeType) where.mimeType = mimeType;

    const [assets, total] = await this.assetRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return {
      assets,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    };
  }

  async findById(tenantId: string, id: string): Promise<Asset> {
    const asset = await this.assetRepository.findOne({
      where: { id, tenantId },
    });
    if (!asset) {
      throw new NotFoundException(`Asset with ID ${id} not found`);
    }
    return asset;
  }

  async findByCategory(tenantId: string, category: string): Promise<Asset[]> {
    this.logger.log(`Finding assets by category: ${category} for tenant ${tenantId}`);
    return this.assetRepository.find({
      where: { tenantId, category },
      order: { createdAt: 'DESC' },
    });
  }

  async update(tenantId: string, id: string, dto: UpdateAssetDto): Promise<Asset> {
    this.logger.log(`Updating asset ${id} for tenant ${tenantId}`);
    const asset = await this.findById(tenantId, id);
    Object.assign(asset, dto);
    return this.assetRepository.save(asset);
  }

  async remove(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    this.logger.log(`Removing asset ${id} for tenant ${tenantId}`);
    const asset = await this.findById(tenantId, id);
    await this.assetRepository.remove(asset);
    return { deleted: true };
  }
}
