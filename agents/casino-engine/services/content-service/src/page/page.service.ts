import { Injectable, Logger, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Page } from './page.entity';
import { CreatePageDto, UpdatePageDto, PageQueryDto } from './dto/page.dto';

@Injectable()
export class PageService {
  private readonly logger = new Logger(PageService.name);

  constructor(
    @InjectRepository(Page)
    private readonly pageRepository: Repository<Page>,
  ) {}

  async create(tenantId: string, dto: CreatePageDto): Promise<Page> {
    this.logger.log(`Creating page "${dto.slug}" for tenant ${tenantId}`);

    // Check slug uniqueness within tenant
    const existing = await this.pageRepository.findOne({
      where: { slug: dto.slug, tenantId },
    });
    if (existing) {
      throw new ConflictException(`Page with slug "${dto.slug}" already exists for this tenant`);
    }

    const page = this.pageRepository.create({
      ...dto,
      tenantId,
    });
    return this.pageRepository.save(page);
  }

  async findAll(tenantId: string, query: PageQueryDto) {
    const { page = 1, limit = 20, isPublished } = query;
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (isPublished !== undefined) where.isPublished = isPublished;

    const [pages, total] = await this.pageRepository.findAndCount({
      where,
      order: { title: 'ASC' },
      skip,
      take: limit,
    });

    return {
      pages,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    };
  }

  async findById(tenantId: string, id: string): Promise<Page> {
    const page = await this.pageRepository.findOne({
      where: { id, tenantId },
    });
    if (!page) {
      throw new NotFoundException(`Page with ID ${id} not found`);
    }
    return page;
  }

  async findBySlug(tenantId: string, slug: string): Promise<Page> {
    this.logger.log(`Finding page by slug: ${slug} for tenant ${tenantId}`);
    const page = await this.pageRepository.findOne({
      where: { slug, tenantId },
    });
    if (!page) {
      throw new NotFoundException(`Page with slug "${slug}" not found`);
    }
    return page;
  }

  async findPublishedBySlug(tenantId: string, slug: string): Promise<Page> {
    this.logger.log(`Finding published page by slug: ${slug} for tenant ${tenantId}`);
    const page = await this.pageRepository.findOne({
      where: { slug, tenantId, isPublished: true },
    });
    if (!page) {
      throw new NotFoundException(`Published page with slug "${slug}" not found`);
    }
    return page;
  }

  async update(tenantId: string, id: string, dto: UpdatePageDto): Promise<Page> {
    this.logger.log(`Updating page ${id} for tenant ${tenantId}`);
    const page = await this.findById(tenantId, id);

    // If changing slug, check uniqueness
    if (dto.slug && dto.slug !== page.slug) {
      const existing = await this.pageRepository.findOne({
        where: { slug: dto.slug, tenantId },
      });
      if (existing) {
        throw new ConflictException(`Page with slug "${dto.slug}" already exists for this tenant`);
      }
    }

    Object.assign(page, dto);
    return this.pageRepository.save(page);
  }

  async remove(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    this.logger.log(`Removing page ${id} for tenant ${tenantId}`);
    const page = await this.findById(tenantId, id);
    await this.pageRepository.remove(page);
    return { deleted: true };
  }
}
