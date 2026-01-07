import { Injectable, NotFoundException, BadRequestException, Logger, Optional, ForbiddenException, ConflictException, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan, In, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Bonus, BonusStatus, BonusType } from './entities/bonus.entity';
import { PlayerBonus, PlayerBonusStatus } from './entities/player-bonus.entity';
import { CreateBonusDto } from './dto/create-bonus.dto';
import { ClaimBonusDto } from './dto/claim-bonus.dto';
import { KafkaService } from '../../shared/kafka/kafka.service';
import { AbusePreventionService } from '../abuse-prevention/abuse-prevention.service';
import dayjs from 'dayjs';

export interface BonusFilters {
  status?: BonusStatus;
  type?: BonusType;
  search?: string;
  activeOnly?: boolean;
}

export interface PlayerBonusFilters {
  status?: PlayerBonusStatus;
  activeOnly?: boolean;
}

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
    @Optional() @Inject(forwardRef(() => AbusePreventionService))
    private abusePreventionService?: AbusePreventionService,
  ) {}

  /**
   * Create bonus campaign - MUST have tenantId
   */
  async createBonus(tenantId: string, dto: CreateBonusDto): Promise<Bonus> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Validate bonus code uniqueness within tenant
    if (dto.bonusCode) {
      const existingCode = await this.bonusRepo.findOne({
        where: { tenantId, bonusCode: dto.bonusCode },
      });
      if (existingCode) {
        throw new ConflictException('Bonus code already exists for this tenant');
      }
    }

    const bonus = this.bonusRepo.create({
      ...dto,
      tenantId,
      status: dto.status || BonusStatus.ACTIVE,
    });

    await this.bonusRepo.save(bonus);

    this.eventEmitter.emit('bonus.created', {
      bonusId: bonus.id,
      tenantId,
      type: bonus.type,
      name: bonus.name,
    });

    return bonus;
  }

  /**
   * Find all bonuses - ALWAYS filter by tenant
   */
  async findAll(tenantId: string, filters?: BonusFilters): Promise<Bonus[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const query = this.bonusRepo.createQueryBuilder('bonus')
      .where('bonus.tenantId = :tenantId', { tenantId });  // MANDATORY tenant filter

    if (filters?.status) {
      query.andWhere('bonus.status = :status', { status: filters.status });
    }

    if (filters?.type) {
      query.andWhere('bonus.type = :type', { type: filters.type });
    }

    if (filters?.search) {
      query.andWhere(
        '(bonus.name ILIKE :search OR bonus.bonusCode ILIKE :search)',
        { search: `%${filters.search}%` }
      );
    }

    if (filters?.activeOnly) {
      query.andWhere('bonus.status = :activeStatus', { activeStatus: BonusStatus.ACTIVE });
      query.andWhere('(bonus.startDate IS NULL OR bonus.startDate <= :now)', { now: new Date() });
      query.andWhere('(bonus.endDate IS NULL OR bonus.endDate >= :now)', { now: new Date() });
    }

    return query
      .orderBy('bonus.priority', 'DESC')
      .addOrderBy('bonus.createdAt', 'DESC')
      .getMany();
  }

  /**
   * Find one bonus - with tenant validation
   */
  async findOne(tenantId: string, id: string): Promise<Bonus> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const bonus = await this.bonusRepo.findOne({
      where: { id, tenantId },  // Double-key lookup
    });

    if (!bonus) {
      throw new NotFoundException('Bonus not found');
    }

    return bonus;
  }

  /**
   * Update bonus - with tenant validation
   */
  async updateBonus(tenantId: string, id: string, updates: Partial<Bonus>): Promise<Bonus> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const bonus = await this.findOne(tenantId, id);

    // Prevent tenantId from being updated
    delete (updates as any).tenantId;

    // Validate new bonus code uniqueness if changing
    if (updates.bonusCode && updates.bonusCode !== bonus.bonusCode) {
      const existingCode = await this.bonusRepo.findOne({
        where: { tenantId, bonusCode: updates.bonusCode },
      });
      if (existingCode && existingCode.id !== id) {
        throw new ConflictException('Bonus code already exists for this tenant');
      }
    }

    Object.assign(bonus, updates);
    const saved = await this.bonusRepo.save(bonus);

    this.eventEmitter.emit('bonus.updated', {
      bonusId: saved.id,
      tenantId: saved.tenantId,
      changes: Object.keys(updates),
    });

    return saved;
  }

  /**
   * Activate bonus
   */
  async activateBonus(tenantId: string, id: string): Promise<Bonus> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const bonus = await this.findOne(tenantId, id);

    if (bonus.status === BonusStatus.ACTIVE) {
      return bonus;
    }

    bonus.status = BonusStatus.ACTIVE;
    const saved = await this.bonusRepo.save(bonus);

    this.eventEmitter.emit('bonus.activated', {
      bonusId: saved.id,
      tenantId: saved.tenantId,
    });

    return saved;
  }

  /**
   * Deactivate bonus
   */
  async deactivateBonus(tenantId: string, id: string): Promise<Bonus> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const bonus = await this.findOne(tenantId, id);

    if (bonus.status === BonusStatus.INACTIVE) {
      return bonus;
    }

    bonus.status = BonusStatus.INACTIVE;
    const saved = await this.bonusRepo.save(bonus);

    this.eventEmitter.emit('bonus.deactivated', {
      bonusId: saved.id,
      tenantId: saved.tenantId,
    });

    return saved;
  }
  /**
   * Claim bonus for player - with full tenant validation
   */
  async claimBonus(tenantId: string, dto: ClaimBonusDto & { playerId: string }): Promise<PlayerBonus> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Validate bonus belongs to tenant
    const bonus = await this.findOne(tenantId, dto.bonusId);

    // Validate bonus is active
    if (bonus.status !== BonusStatus.ACTIVE) {
      throw new BadRequestException('Bonus is not active');
    }

    // Validate bonus is within validity period
    if (bonus.startDate && new Date() < new Date(bonus.startDate)) {
      throw new BadRequestException('Bonus is not yet available');
    }
    if (bonus.endDate && new Date() > new Date(bonus.endDate)) {
      throw new BadRequestException('Bonus has expired');
    }

    // Validate bonus code if required
    if (bonus.requiresCode && bonus.bonusCode !== dto.bonusCode) {
      throw new BadRequestException('Invalid bonus code');
    }

    // Check if player already has this bonus (not cancelled/expired/forfeited)
    const existingClaim = await this.playerBonusRepo.findOne({
      where: {
        tenantId,
        playerId: dto.playerId,
        bonusId: dto.bonusId,
        status: Not(In([PlayerBonusStatus.CANCELLED, PlayerBonusStatus.EXPIRED, PlayerBonusStatus.FORFEITED])),
      },
    });

    if (existingClaim) {
      throw new ConflictException('Player already has this bonus');
    }

    // ABUSE PREVENTION: Check bonus stacking
    if (this.abusePreventionService) {
      const stackingCheck = await this.abusePreventionService.canClaimBonus(dto.playerId, tenantId);
      if (!stackingCheck.isValid) {
        throw new BadRequestException(stackingCheck.reason);
      }
    }

    // Check eligibility criteria
    const eligibility = await this.checkEligibility(tenantId, dto.playerId, bonus, dto.depositAmount);
    if (!eligibility.eligible) {
      throw new BadRequestException(eligibility.reason);
    }

    const bonusAmount = this.calculateBonusAmount(bonus, dto.depositAmount);
    const wageringRequired = bonusAmount * bonus.wageringMultiplier;
    const expiresAt = dayjs().add(bonus.validityDays, 'day').toDate();

    const playerBonus = this.playerBonusRepo.create({
      tenantId,  // Explicit tenant assignment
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

    // Publish to Kafka with tenantId
    this.kafkaService?.publishBonusClaimed({
      playerId: dto.playerId,
      bonusId: bonus.id,
      playerBonusId: playerBonus.id,
      amount: bonusAmount,
      tenantId,
    });

    return playerBonus;
  }

  /**
   * Get player bonuses - tenant-scoped
   */
  async getPlayerBonuses(tenantId: string, playerId: string, filters?: PlayerBonusFilters): Promise<PlayerBonus[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const query = this.playerBonusRepo
      .createQueryBuilder('pb')
      .leftJoinAndSelect('pb.bonus', 'bonus')
      .where('pb.tenantId = :tenantId', { tenantId })
      .andWhere('pb.playerId = :playerId', { playerId });

    if (filters?.status) {
      query.andWhere('pb.status = :status', { status: filters.status });
    }

    if (filters?.activeOnly) {
      query.andWhere('pb.status IN (:...activeStatuses)', {
        activeStatuses: [PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING],
      });
    }

    return query.orderBy('pb.createdAt', 'DESC').getMany();
  }

  /**
   * Get available bonuses for player - bonuses they can claim
   */
  async getAvailableBonuses(tenantId: string, playerId: string): Promise<Bonus[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const now = new Date();

    // Get all active bonuses
    const activeBonuses = await this.bonusRepo
      .createQueryBuilder('bonus')
      .where('bonus.tenantId = :tenantId', { tenantId })
      .andWhere('bonus.status = :status', { status: BonusStatus.ACTIVE })
      .andWhere('(bonus.startDate IS NULL OR bonus.startDate <= :now)', { now })
      .andWhere('(bonus.endDate IS NULL OR bonus.endDate >= :now)', { now })
      .orderBy('bonus.priority', 'DESC')
      .addOrderBy('bonus.createdAt', 'DESC')
      .getMany();

    // Get player's existing bonuses to filter out already claimed ones
    const existingBonuses = await this.playerBonusRepo.find({
      where: {
        tenantId,
        playerId,
        status: Not(In([PlayerBonusStatus.CANCELLED, PlayerBonusStatus.EXPIRED, PlayerBonusStatus.FORFEITED])),
      },
    });

    const claimedBonusIds = new Set(existingBonuses.map(pb => pb.bonusId));

    // Filter out bonuses the player has already claimed (unless they're claimable multiple times)
    return activeBonuses.filter(bonus => {
      // If bonus is welcome type, only show if player hasn't claimed it before
      if (bonus.type === BonusType.WELCOME) {
        const everClaimed = existingBonuses.some(pb => pb.bonusId === bonus.id);
        return !everClaimed;
      }

      // For other bonus types, exclude if currently active
      return !claimedBonusIds.has(bonus.id);
    });
  }

  /**
   * Delete bonus - soft delete with tenant validation
   */
  async deleteBonus(tenantId: string, id: string): Promise<void> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const bonus = await this.findOne(tenantId, id);

    // Check for active player bonuses
    const activePlayerBonuses = await this.playerBonusRepo.count({
      where: {
        bonusId: id,
        tenantId,
        status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
      },
    });

    if (activePlayerBonuses > 0) {
      throw new BadRequestException(
        `Cannot delete bonus with ${activePlayerBonuses} active player bonuses`
      );
    }

    // Soft delete by setting status to INACTIVE (or remove if preferred)
    bonus.status = BonusStatus.INACTIVE;
    await this.bonusRepo.save(bonus);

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
