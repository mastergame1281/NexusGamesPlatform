import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { Player } from './entities/player.entity';
import { UpdatePlayerDto } from './dto/update-player.dto';

export interface PaginatedPlayers {
  data: Player[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PlayerFilters {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  vipTier?: string;
}

@Injectable()
export class PlayerService {
  constructor(
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
  ) {}

  async findAll(tenantId: string): Promise<Player[]> {
    return this.playerRepo.find({ where: { tenantId } });
  }

  async findAllPaginated(filters: PlayerFilters = {}): Promise<PaginatedPlayers> {
    const page = filters.page || 1;
    const limit = filters.limit || 10;
    const skip = (page - 1) * limit;

    const queryBuilder = this.playerRepo.createQueryBuilder('player')
      .where('player.deletedAt IS NULL');

    if (filters.status) {
      queryBuilder.andWhere('player.status = :status', { status: filters.status });
    }

    if (filters.vipTier) {
      queryBuilder.andWhere('player.vipTier = :vipTier', { vipTier: filters.vipTier });
    }

    if (filters.search) {
      queryBuilder.andWhere(
        '(player.email ILIKE :search OR player.username ILIKE :search OR player.firstName ILIKE :search OR player.lastName ILIKE :search)',
        { search: `%${filters.search}%` }
      );
    }

    const [data, total] = await queryBuilder
      .orderBy('player.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<Player> {
    const player = await this.playerRepo.findOne({ where: { id } });
    if (!player) {
      throw new NotFoundException(`Player ${id} not found`);
    }
    return player;
  }

  async findByEmail(email: string): Promise<Player | null> {
    return this.playerRepo.findOne({ where: { email } });
  }

  async update(id: string, dto: UpdatePlayerDto): Promise<Player> {
    await this.playerRepo.update(id, dto);
    return this.findOne(id);
  }

  async suspend(id: string): Promise<Player> {
    await this.playerRepo.update(id, { status: 'SUSPENDED' as any });
    return this.findOne(id);
  }

  async activate(id: string): Promise<Player> {
    await this.playerRepo.update(id, { status: 'ACTIVE' as any });
    return this.findOne(id);
  }

  async delete(id: string): Promise<void> {
    await this.playerRepo.update(id, { deletedAt: new Date() });
  }
}
