import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LobbySection } from './lobby-section.entity';
import { CreateLobbySectionDto, UpdateLobbySectionDto, LobbySectionQueryDto } from './dto/lobby-section.dto';

@Injectable()
export class LobbySectionService {
  private readonly logger = new Logger(LobbySectionService.name);

  constructor(
    @InjectRepository(LobbySection)
    private readonly sectionRepository: Repository<LobbySection>,
  ) {}

  async create(tenantId: string, dto: CreateLobbySectionDto): Promise<LobbySection> {
    this.logger.log(`Creating lobby section "${dto.name}" for tenant ${tenantId}`);
    const section = this.sectionRepository.create({
      ...dto,
      tenantId,
    });
    return this.sectionRepository.save(section);
  }

  async findAll(tenantId: string, query: LobbySectionQueryDto) {
    const { page = 1, limit = 20, sectionType, isActive } = query;
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (sectionType) where.sectionType = sectionType;
    if (isActive !== undefined) where.isActive = isActive;

    const [sections, total] = await this.sectionRepository.findAndCount({
      where,
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return {
      sections,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    };
  }

  async findActive(tenantId: string): Promise<LobbySection[]> {
    this.logger.log(`Finding active lobby sections for tenant ${tenantId}`);
    return this.sectionRepository.find({
      where: { tenantId, isActive: true },
      order: { sortOrder: 'ASC' },
    });
  }

  async findById(tenantId: string, id: string): Promise<LobbySection> {
    const section = await this.sectionRepository.findOne({
      where: { id, tenantId },
    });
    if (!section) {
      throw new NotFoundException(`Lobby section with ID ${id} not found`);
    }
    return section;
  }

  async findBySlug(tenantId: string, slug: string): Promise<LobbySection> {
    this.logger.log(`Finding lobby section by slug: ${slug} for tenant ${tenantId}`);
    const section = await this.sectionRepository.findOne({
      where: { slug, tenantId },
    });
    if (!section) {
      throw new NotFoundException(`Lobby section with slug "${slug}" not found`);
    }
    return section;
  }

  async findByType(tenantId: string, sectionType: string): Promise<LobbySection[]> {
    this.logger.log(`Finding lobby sections by type: ${sectionType} for tenant ${tenantId}`);
    return this.sectionRepository.find({
      where: { tenantId, sectionType, isActive: true },
      order: { sortOrder: 'ASC' },
    });
  }

  async update(tenantId: string, id: string, dto: UpdateLobbySectionDto): Promise<LobbySection> {
    this.logger.log(`Updating lobby section ${id} for tenant ${tenantId}`);
    const section = await this.findById(tenantId, id);
    Object.assign(section, dto);
    return this.sectionRepository.save(section);
  }

  async updateGameIds(tenantId: string, id: string, gameIds: string[]): Promise<LobbySection> {
    this.logger.log(`Updating game IDs for lobby section ${id}, tenant ${tenantId}`);
    const section = await this.findById(tenantId, id);
    section.gameIds = gameIds;
    return this.sectionRepository.save(section);
  }

  async remove(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    this.logger.log(`Removing lobby section ${id} for tenant ${tenantId}`);
    const section = await this.findById(tenantId, id);
    await this.sectionRepository.remove(section);
    return { deleted: true };
  }

  /**
   * Get the full lobby layout with all active sections ordered by sortOrder.
   * This is the primary player-facing endpoint.
   */
  async getLobbyLayout(tenantId: string): Promise<LobbySection[]> {
    this.logger.log(`Getting lobby layout for tenant ${tenantId}`);
    return this.sectionRepository.find({
      where: { tenantId, isActive: true },
      order: { sortOrder: 'ASC' },
    });
  }
}
