import {
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { League } from './entities/league.entity';
import { CreateLeagueDto } from './dto/create-league.dto';
import { UpdateLeagueDto } from './dto/update-league.dto';

@Injectable()
export class LeaguesService {
  private readonly logger = new Logger(LeaguesService.name);

  constructor(
    @InjectRepository(League)
    private readonly leagueRepo: Repository<League>,
  ) {}

  async create(tenantId: string, dto: CreateLeagueDto): Promise<League> {
    const league = this.leagueRepo.create({
      ...dto,
      tenant_id: tenantId,
    });
    const saved = await this.leagueRepo.save(league);
    this.logger.log(
      `[${tenantId}] Created league: ${saved.name} (${saved.id})`,
    );
    return saved;
  }

  async findAll(
    tenantId: string,
    sportId?: string,
    activeOnly = false,
  ): Promise<League[]> {
    const qb = this.leagueRepo
      .createQueryBuilder('league')
      .leftJoinAndSelect('league.sport', 'sport')
      .where('league.tenant_id = :tenantId', { tenantId });

    if (sportId) {
      qb.andWhere('league.sport_id = :sportId', { sportId });
    }

    if (activeOnly) {
      qb.andWhere('league.is_active = :isActive', { isActive: true });
    }

    qb.orderBy('league.sort_order', 'ASC').addOrderBy('league.name', 'ASC');

    return qb.getMany();
  }

  async findOne(tenantId: string, id: string): Promise<League> {
    const league = await this.leagueRepo.findOne({
      where: { id, tenant_id: tenantId },
      relations: ['sport'],
    });
    if (!league) {
      throw new NotFoundException(`League with id '${id}' not found`);
    }
    return league;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateLeagueDto,
  ): Promise<League> {
    const league = await this.findOne(tenantId, id);
    Object.assign(league, dto);
    const updated = await this.leagueRepo.save(league);
    this.logger.log(
      `[${tenantId}] Updated league: ${updated.name} (${updated.id})`,
    );
    return updated;
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const league = await this.findOne(tenantId, id);
    await this.leagueRepo.remove(league);
    this.logger.log(`[${tenantId}] Deleted league: ${id}`);
  }
}
