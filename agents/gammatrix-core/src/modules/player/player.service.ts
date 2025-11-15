import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Player } from './entities/player.entity';
import { UpdatePlayerDto } from './dto/update-player.dto';

@Injectable()
export class PlayerService {
  constructor(
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
  ) {}

  async findAll(tenantId: string): Promise<Player[]> {
    return this.playerRepo.find({ where: { tenantId } });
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
