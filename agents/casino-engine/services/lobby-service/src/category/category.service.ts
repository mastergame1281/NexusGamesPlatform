import { Injectable, Logger, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { LobbyCategory } from './category.entity';
import { CreateCategoryDto, UpdateCategoryDto, CategoryQueryDto } from './dto/category.dto';

@Injectable()
export class CategoryService {
  private readonly logger = new Logger(CategoryService.name);

  constructor(
    @InjectRepository(LobbyCategory)
    private readonly categoryRepository: Repository<LobbyCategory>,
  ) {}

  async create(tenantId: string, dto: CreateCategoryDto): Promise<LobbyCategory> {
    this.logger.log(`Creating category "${dto.name}" for tenant ${tenantId}`);

    // Check slug uniqueness within tenant
    const existing = await this.categoryRepository.findOne({
      where: { slug: dto.slug, tenantId },
    });
    if (existing) {
      throw new ConflictException(`Category with slug "${dto.slug}" already exists for this tenant`);
    }

    const category = this.categoryRepository.create({
      ...dto,
      tenantId,
    });
    return this.categoryRepository.save(category);
  }

  async findAll(tenantId: string, query: CategoryQueryDto) {
    const { page = 1, limit = 50, isActive, parentId } = query;
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (isActive !== undefined) where.isActive = isActive;
    if (parentId) where.parentId = parentId;

    const [categories, total] = await this.categoryRepository.findAndCount({
      where,
      relations: ['parent'],
      order: { sortOrder: 'ASC', name: 'ASC' },
      skip,
      take: limit,
    });

    return {
      categories,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    };
  }

  async findActive(tenantId: string): Promise<LobbyCategory[]> {
    this.logger.log(`Finding active categories for tenant ${tenantId}`);
    return this.categoryRepository.find({
      where: { tenantId, isActive: true },
      relations: ['parent'],
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async findRoot(tenantId: string): Promise<LobbyCategory[]> {
    this.logger.log(`Finding root categories for tenant ${tenantId}`);
    return this.categoryRepository.find({
      where: { tenantId, parentId: IsNull(), isActive: true },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async findById(tenantId: string, id: string): Promise<LobbyCategory> {
    const category = await this.categoryRepository.findOne({
      where: { id, tenantId },
      relations: ['parent'],
    });
    if (!category) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }
    return category;
  }

  async findBySlug(tenantId: string, slug: string): Promise<LobbyCategory> {
    this.logger.log(`Finding category by slug: ${slug} for tenant ${tenantId}`);
    const category = await this.categoryRepository.findOne({
      where: { slug, tenantId },
      relations: ['parent'],
    });
    if (!category) {
      throw new NotFoundException(`Category with slug "${slug}" not found`);
    }
    return category;
  }

  async findChildren(tenantId: string, parentId: string): Promise<LobbyCategory[]> {
    this.logger.log(`Finding children of category ${parentId} for tenant ${tenantId}`);
    return this.categoryRepository.find({
      where: { tenantId, parentId, isActive: true },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async update(tenantId: string, id: string, dto: UpdateCategoryDto): Promise<LobbyCategory> {
    this.logger.log(`Updating category ${id} for tenant ${tenantId}`);
    const category = await this.findById(tenantId, id);

    // If changing slug, check uniqueness
    if (dto.slug && dto.slug !== category.slug) {
      const existing = await this.categoryRepository.findOne({
        where: { slug: dto.slug, tenantId },
      });
      if (existing) {
        throw new ConflictException(`Category with slug "${dto.slug}" already exists for this tenant`);
      }
    }

    Object.assign(category, dto);
    return this.categoryRepository.save(category);
  }

  async remove(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    this.logger.log(`Removing category ${id} for tenant ${tenantId}`);
    const category = await this.findById(tenantId, id);
    await this.categoryRepository.remove(category);
    return { deleted: true };
  }
}
