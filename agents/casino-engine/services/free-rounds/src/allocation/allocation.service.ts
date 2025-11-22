import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Allocation } from './allocation.entity';
import { Cron } from '@nestjs/schedule';

@Injectable()
export class AllocationService {
  constructor(
    @InjectRepository(Allocation)
    private allocationRepo: Repository<Allocation>
  ) {}

  async allocateFreeRounds(dto: any) {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + dto.expiryDays);

    const allocation = this.allocationRepo.create({
      campaignId: dto.campaignId,
      playerId: dto.playerId,
      roundsTotal: dto.roundsCount,
      roundsRemaining: dto.roundsCount,
      wageringRequired: dto.wagering || 0,
      expiresAt,
      status: 'active'
    });

    return this.allocationRepo.save(allocation);
  }

  async getPlayerAllocations(playerId: string) {
    return this.allocationRepo.find({
      where: { playerId, status: 'active' }
    });
  }

  async useRound(allocationId: string, dto: any) {
    const allocation = await this.allocationRepo.findOne({ where: { id: allocationId } });

    if (!allocation) {
      throw new Error(`Allocation ${allocationId} not found`);
    }

    allocation.roundsUsed++;
    allocation.roundsRemaining--;
    allocation.totalWin += dto.winAmount || 0;
    allocation.wageringCompleted += dto.betAmount || 0;

    if (allocation.roundsRemaining === 0 || allocation.wageringCompleted >= allocation.wageringRequired) {
      allocation.status = 'completed';
      allocation.completedAt = new Date();
    }

    return this.allocationRepo.save(allocation);
  }

  @Cron('0 0 * * *') // Daily at midnight
  async expireAllocations() {
    await this.allocationRepo.update(
      { status: 'active', expiresAt: new Date() as any },
      { status: 'expired' }
    );
  }
}
