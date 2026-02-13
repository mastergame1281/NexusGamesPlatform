import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { Allocation } from './allocation.entity';
import { CampaignService } from '../campaign/campaign.service';
import {
  CreateAllocationDto,
  BulkAllocateDto,
  UseRoundDto,
  CancelAllocationDto,
  AllocationQueryDto,
} from './dto/allocation.dto';

@Injectable()
export class AllocationService {
  private readonly logger = new Logger(AllocationService.name);

  constructor(
    @InjectRepository(Allocation)
    private readonly allocationRepo: Repository<Allocation>,
    private readonly campaignService: CampaignService,
  ) {}

  async allocate(tenantId: string, dto: CreateAllocationDto): Promise<Allocation> {
    const campaign = await this.campaignService.findById(tenantId, dto.campaignId);

    if (!campaign.isActive) {
      throw new BadRequestException('Campaign is not active');
    }

    const now = new Date();
    if (campaign.startsAt > now) {
      throw new BadRequestException('Campaign has not started yet');
    }
    if (campaign.endsAt && campaign.endsAt < now) {
      throw new BadRequestException('Campaign has ended');
    }
    if (campaign.maxAllocations && campaign.allocationsCount >= campaign.maxAllocations) {
      throw new ConflictException('Campaign has reached maximum allocations');
    }

    // Check player doesn't already have active allocation for this campaign
    const existing = await this.allocationRepo.findOne({
      where: { tenantId, campaignId: dto.campaignId, playerId: dto.playerId, status: 'active' },
    });
    if (existing) {
      throw new ConflictException('Player already has an active allocation for this campaign');
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + campaign.expiryDays);

    const wageringRequired = campaign.wageringMultiplier > 0
      ? campaign.roundsCount * campaign.coinValue * campaign.betLevel * campaign.wageringMultiplier
      : 0;

    const allocation = this.allocationRepo.create({
      tenantId,
      campaignId: dto.campaignId,
      playerId: dto.playerId,
      roundsTotal: campaign.roundsCount,
      roundsRemaining: campaign.roundsCount,
      currency: campaign.currency,
      gameIds: campaign.gameIds,
      coinValue: campaign.coinValue,
      betLevel: campaign.betLevel,
      wageringRequired,
      expiresAt,
      status: 'active',
    });

    const saved = await this.allocationRepo.save(allocation);
    await this.campaignService.incrementAllocations(dto.campaignId);

    this.logger.log(
      `[${tenantId}] Allocated ${campaign.roundsCount} free rounds to player ${dto.playerId} from campaign ${campaign.name}`,
    );
    return saved;
  }

  async bulkAllocate(tenantId: string, dto: BulkAllocateDto) {
    const results: { playerId: string; success: boolean; allocationId?: string; error?: string }[] = [];

    for (const playerId of dto.playerIds) {
      try {
        const allocation = await this.allocate(tenantId, {
          campaignId: dto.campaignId,
          playerId,
        });
        results.push({ playerId, success: true, allocationId: allocation.id });
      } catch (error) {
        results.push({ playerId, success: false, error: (error as Error).message });
      }
    }

    const succeeded = results.filter((r) => r.success).length;
    this.logger.log(
      `[${tenantId}] Bulk allocation: ${succeeded}/${dto.playerIds.length} succeeded`,
    );

    return {
      total: dto.playerIds.length,
      succeeded,
      failed: dto.playerIds.length - succeeded,
      results,
    };
  }

  async findAll(tenantId: string, query: AllocationQueryDto) {
    const { page = 1, limit = 50, playerId, campaignId, status } = query;
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (playerId) where.playerId = playerId;
    if (campaignId) where.campaignId = campaignId;
    if (status) where.status = status;

    const [allocations, total] = await this.allocationRepo.findAndCount({
      where,
      relations: ['campaign'],
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return {
      allocations,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    };
  }

  async findById(tenantId: string, id: string): Promise<Allocation> {
    const allocation = await this.allocationRepo.findOne({
      where: { id, tenantId },
      relations: ['campaign'],
    });
    if (!allocation) {
      throw new NotFoundException(`Allocation with ID ${id} not found`);
    }
    return allocation;
  }

  async getPlayerAllocations(tenantId: string, playerId: string): Promise<Allocation[]> {
    return this.allocationRepo.find({
      where: { tenantId, playerId },
      relations: ['campaign'],
      order: { createdAt: 'DESC' },
    });
  }

  async getPlayerActiveAllocations(tenantId: string, playerId: string): Promise<Allocation[]> {
    return this.allocationRepo.find({
      where: { tenantId, playerId, status: 'active' },
      relations: ['campaign'],
      order: { expiresAt: 'ASC' },
    });
  }

  async useRound(tenantId: string, allocationId: string, dto: UseRoundDto): Promise<Allocation> {
    const allocation = await this.findById(tenantId, allocationId);

    if (allocation.status !== 'active') {
      throw new BadRequestException(`Allocation is ${allocation.status}, not active`);
    }
    if (allocation.roundsRemaining <= 0) {
      throw new BadRequestException('No rounds remaining');
    }
    if (!allocation.gameIds.includes(dto.gameId)) {
      throw new BadRequestException(`Game ${dto.gameId} is not eligible for this allocation`);
    }

    allocation.roundsUsed++;
    allocation.roundsRemaining--;
    allocation.totalWin = Number(allocation.totalWin) + dto.winAmount;
    allocation.wageringCompleted = Number(allocation.wageringCompleted) + dto.betAmount;

    if (allocation.roundsRemaining === 0) {
      if (allocation.wageringRequired > 0 && allocation.wageringCompleted < allocation.wageringRequired) {
        allocation.status = 'wagering';
      } else {
        allocation.status = 'completed';
        allocation.completedAt = new Date();
      }
    }

    const saved = await this.allocationRepo.save(allocation);
    this.logger.log(
      `[${tenantId}] Round used on allocation ${allocationId}: ${allocation.roundsUsed}/${allocation.roundsTotal} (win: ${dto.winAmount})`,
    );
    return saved;
  }

  async completeWagering(tenantId: string, allocationId: string, betAmount: number): Promise<Allocation> {
    const allocation = await this.findById(tenantId, allocationId);

    if (allocation.status !== 'wagering') {
      throw new BadRequestException(`Allocation is ${allocation.status}, not in wagering phase`);
    }

    allocation.wageringCompleted = Number(allocation.wageringCompleted) + betAmount;

    if (allocation.wageringCompleted >= allocation.wageringRequired) {
      allocation.status = 'completed';
      allocation.completedAt = new Date();
      this.logger.log(`[${tenantId}] Wagering completed for allocation ${allocationId}`);
    }

    return this.allocationRepo.save(allocation);
  }

  async cancel(tenantId: string, id: string, dto: CancelAllocationDto): Promise<Allocation> {
    const allocation = await this.findById(tenantId, id);

    if (allocation.status === 'completed' || allocation.status === 'expired') {
      throw new BadRequestException(`Cannot cancel ${allocation.status} allocation`);
    }

    allocation.status = 'cancelled';
    allocation.cancelledAt = new Date();
    allocation.cancelledReason = dto.reason;

    this.logger.log(`[${tenantId}] Cancelled allocation ${id}: ${dto.reason}`);
    return this.allocationRepo.save(allocation);
  }

  @Cron('0 */15 * * * *') // Every 15 minutes
  async expireAllocations() {
    const now = new Date();
    const result = await this.allocationRepo
      .createQueryBuilder()
      .update(Allocation)
      .set({ status: 'expired' })
      .where('status = :status', { status: 'active' })
      .andWhere('expires_at < :now', { now })
      .execute();

    if (result.affected && result.affected > 0) {
      this.logger.log(`Expired ${result.affected} free round allocations`);
    }

    // Also expire wagering-phase allocations past their expiry
    const wagerResult = await this.allocationRepo
      .createQueryBuilder()
      .update(Allocation)
      .set({ status: 'expired' })
      .where('status = :status', { status: 'wagering' })
      .andWhere('expires_at < :now', { now })
      .execute();

    if (wagerResult.affected && wagerResult.affected > 0) {
      this.logger.log(`Expired ${wagerResult.affected} wagering-phase allocations`);
    }
  }
}
