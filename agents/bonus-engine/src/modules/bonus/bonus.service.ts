import { Injectable, NotFoundException, BadRequestException, Logger, Optional, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Bonus, BonusStatus, BonusType } from './entities/bonus.entity';
import { PlayerBonus, PlayerBonusStatus } from './entities/player-bonus.entity';
import { CreateBonusDto } from './dto/create-bonus.dto';
import { ClaimBonusDto } from './dto/claim-bonus.dto';
import { KafkaService } from '../../shared/kafka/kafka.service';
import dayjs from 'dayjs';

@Injectable()
export class BonusService {
  private readonly logger = new Logger(BonusService.name);

  constructor(
    @InjectRepository(Bonus)
    private bonusRepo: Repository<Bonus>,
    @InjectRepository(PlayerBonus)
    private playerBonusRepo: Repository<PlayerBonus>,
    private eventEmitter: EventEmitter2,
    @Optional() private kafkaService?: KafkaService,
  ) {}

  async createBonus(tenantId: string, dto: CreateBonusDto): Promise<Bonus> {
    const bonus = this.bonusRepo.create({ ...dto, tenantId });
    await this.bonusRepo.save(bonus);

    this.eventEmitter.emit('bonus.created', { bonusId: bonus.id, tenantId });
    return bonus;
  }

  async findAll(tenantId: string, filters?: { status?: BonusStatus; type?: BonusType }): Promise<Bonus[]> {
    const query = this.bonusRepo.createQueryBuilder('bonus');

    // Always filter by tenantId for tenant isolation
    query.where('bonus.tenantId = :tenantId', { tenantId });

    if (filters?.status) {
      query.andWhere('bonus.status = :status', { status: filters.status });
    }

    if (filters?.type) {
      query.andWhere('bonus.type = :type', { type: filters.type });
    }

    query.andWhere('(bonus.startDate IS NULL OR bonus.startDate <= :now)', { now: new Date() });
    query.andWhere('(bonus.endDate IS NULL OR bonus.endDate >= :now)', { now: new Date() });

    return query.orderBy('bonus.priority', 'DESC').getMany();
  }

  async findOne(tenantId: string, id: string): Promise<Bonus> {
    const bonus = await this.bonusRepo.findOne({ where: { id, tenantId } });
    if (!bonus) throw new NotFoundException('Bonus not found');
    return bonus;
  }

  async updateBonus(tenantId: string, id: string, updates: Partial<Bonus>): Promise<Bonus> {
    const bonus = await this.findOne(tenantId, id);
    // Prevent tenantId from being updated
    delete updates.tenantId;
    Object.assign(bonus, updates);
    return this.bonusRepo.save(bonus);
  }

  async claimBonus(tenantId: string, dto: ClaimBonusDto): Promise<PlayerBonus> {
    const bonus = await this.findOne(tenantId, dto.bonusId);

    if (bonus.status !== BonusStatus.ACTIVE) {
      throw new BadRequestException('Bonus is not active');
    }

    if (bonus.requiresCode && bonus.bonusCode !== dto.bonusCode) {
      throw new BadRequestException('Invalid bonus code');
    }

    const eligibility = await this.checkEligibility(tenantId, dto.playerId, bonus, dto.depositAmount);
    if (!eligibility.eligible) {
      throw new BadRequestException(eligibility.reason);
    }

    const bonusAmount = this.calculateBonusAmount(bonus, dto.depositAmount);
    const wageringRequired = bonusAmount * bonus.wageringMultiplier;
    const expiresAt = dayjs().add(bonus.validityDays, 'day').toDate();

    const playerBonus = this.playerBonusRepo.create({
      tenantId,
      playerId: dto.playerId,
      bonusId: bonus.id,
      bonusAmount,
      wageringRequired,
      bonusBalance: bonusAmount,
      freeSpinsRemaining: bonus.freeSpinsCount,
      expiresAt,
      status: PlayerBonusStatus.ACTIVE,
      activatedAt: new Date(),
    });

    await this.playerBonusRepo.save(playerBonus);

    this.eventEmitter.emit('bonus.claimed', {
      playerBonusId: playerBonus.id,
      playerId: dto.playerId,
      bonusId: bonus.id,
      amount: bonusAmount,
      tenantId,
    });

    // Publish to Kafka
    this.kafkaService?.publishBonusClaimed({
      playerId: dto.playerId,
      bonusId: bonus.id,
      playerBonusId: playerBonus.id,
      amount: bonusAmount,
      tenantId,
    });

    return playerBonus;
  }

  async getPlayerBonuses(tenantId: string, playerId: string, status?: PlayerBonusStatus): Promise<PlayerBonus[]> {
    const query = this.playerBonusRepo
      .createQueryBuilder('pb')
      .leftJoinAndSelect('pb.bonus', 'bonus')
      .where('pb.tenantId = :tenantId', { tenantId })
      .andWhere('pb.playerId = :playerId', { playerId });

    if (status) {
      query.andWhere('pb.status = :status', { status });
    }

    return query.orderBy('pb.createdAt', 'DESC').getMany();
  }

  async deleteBonus(tenantId: string, id: string): Promise<void> {
    const bonus = await this.findOne(tenantId, id);
    await this.bonusRepo.remove(bonus);
    this.eventEmitter.emit('bonus.deleted', { bonusId: id, tenantId });
  }

  async forfeitBonus(tenantId: string, playerBonusId: string, playerId: string): Promise<PlayerBonus> {
    const playerBonus = await this.playerBonusRepo.findOne({
      where: { id: playerBonusId, playerId, tenantId },
    });

    if (!playerBonus) throw new NotFoundException('Player bonus not found');

    if (![PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING].includes(playerBonus.status)) {
      throw new BadRequestException('Cannot forfeit this bonus');
    }

    playerBonus.status = PlayerBonusStatus.FORFEITED;
    playerBonus.bonusBalance = 0;
    await this.playerBonusRepo.save(playerBonus);

    this.eventEmitter.emit('bonus.forfeited', { playerBonusId, playerId, tenantId });

    // Publish to Kafka
    this.kafkaService?.publishBonusForfeited({ playerId, playerBonusId, tenantId });

    return playerBonus;
  }

  /**
   * Find bonuses that should be auto-claimed for a specific tenant
   */
  async findAutoclaimBonuses(tenantId: string, type: string): Promise<Bonus[]> {
    return this.bonusRepo.find({
      where: {
        tenantId,
        type: type as BonusType,
        status: BonusStatus.ACTIVE,
        isAutoClaim: true,
      },
    });
  }

  private async checkEligibility(
    tenantId: string,
    playerId: string,
    bonus: Bonus,
    depositAmount?: number,
  ): Promise<{ eligible: boolean; reason?: string }> {
    const activeBonuses = await this.playerBonusRepo.count({
      where: {
        tenantId,
        playerId,
        status: PlayerBonusStatus.ACTIVE,
      },
    });

    const maxActive = parseInt(process.env.MAX_ACTIVE_BONUSES_PER_PLAYER || '5');
    if (activeBonuses >= maxActive) {
      return { eligible: false, reason: 'Max active bonuses reached' };
    }

    if (bonus.type === BonusType.DEPOSIT && depositAmount) {
      if (bonus.minDeposit && depositAmount < bonus.minDeposit) {
        return { eligible: false, reason: 'Deposit amount too low' };
      }
    }

    const previousClaims = await this.playerBonusRepo.count({
      where: { tenantId, playerId, bonusId: bonus.id },
    });

    if (previousClaims > 0 && bonus.type === BonusType.WELCOME) {
      return { eligible: false, reason: 'Welcome bonus already claimed' };
    }

    return { eligible: true };
  }

  private calculateBonusAmount(bonus: Bonus, depositAmount?: number): number {
    if (bonus.amount) return bonus.amount;

    if (bonus.percentage && depositAmount) {
      const calculated = (depositAmount * bonus.percentage) / 100;
      return bonus.maxBonus ? Math.min(calculated, bonus.maxBonus) : calculated;
    }

    return 0;
  }
}
