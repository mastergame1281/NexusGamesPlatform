import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Sport } from './entities/sport.entity';
import { CreateSportDto } from './dto/create-sport.dto';
import { UpdateSportDto } from './dto/update-sport.dto';

@Injectable()
export class SportsService {
  private readonly logger = new Logger(SportsService.name);

  constructor(
    @InjectRepository(Sport)
    private readonly sportRepo: Repository<Sport>,
  ) {}

  async create(tenantId: string, dto: CreateSportDto): Promise<Sport> {
    // Check for duplicate slug within tenant
    const existing = await this.sportRepo.findOne({
      where: { slug: dto.slug, tenant_id: tenantId },
    });
    if (existing) {
      throw new ConflictException(
        `Sport with slug '${dto.slug}' already exists for this tenant`,
      );
    }

    const sport = this.sportRepo.create({
      ...dto,
      tenant_id: tenantId,
    });
    const saved = await this.sportRepo.save(sport);
    this.logger.log(
      `[${tenantId}] Created sport: ${saved.name} (${saved.id})`,
    );
    return saved;
  }

  async findAll(
    tenantId: string,
    activeOnly = false,
  ): Promise<Sport[]> {
    const where: Record<string, unknown> = { tenant_id: tenantId };
    if (activeOnly) {
      where.is_active = true;
    }
    return this.sportRepo.find({
      where,
      order: { sort_order: 'ASC', name: 'ASC' },
    });
  }

  async findOne(tenantId: string, id: string): Promise<Sport> {
    const sport = await this.sportRepo.findOne({
      where: { id, tenant_id: tenantId },
      relations: ['leagues'],
    });
    if (!sport) {
      throw new NotFoundException(`Sport with id '${id}' not found`);
    }
    return sport;
  }

  async findBySlug(tenantId: string, slug: string): Promise<Sport> {
    const sport = await this.sportRepo.findOne({
      where: { slug, tenant_id: tenantId },
      relations: ['leagues'],
    });
    if (!sport) {
      throw new NotFoundException(`Sport with slug '${slug}' not found`);
    }
    return sport;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateSportDto,
  ): Promise<Sport> {
    const sport = await this.findOne(tenantId, id);

    if (dto.slug && dto.slug !== sport.slug) {
      const existing = await this.sportRepo.findOne({
        where: { slug: dto.slug, tenant_id: tenantId },
      });
      if (existing && existing.id !== id) {
        throw new ConflictException(
          `Sport with slug '${dto.slug}' already exists for this tenant`,
        );
      }
    }

    Object.assign(sport, dto);
    const updated = await this.sportRepo.save(sport);
    this.logger.log(
      `[${tenantId}] Updated sport: ${updated.name} (${updated.id})`,
    );
    return updated;
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const sport = await this.findOne(tenantId, id);
    await this.sportRepo.remove(sport);
    this.logger.log(`[${tenantId}] Deleted sport: ${id}`);
  }
}
