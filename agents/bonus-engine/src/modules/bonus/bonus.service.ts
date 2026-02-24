import { Injectable, NotFoundException, BadRequestException, Logger, Optional, ForbiddenException, ConflictException, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan, In, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Bonus, BonusStatus, BonusType } from './entities/bonus.entity';
import { PlayerBonus, PlayerBonusStatus } from './entities/player-bonus.entity';
import { CreateBonusDto } from './dto/create-bonus.dto';
import { ClaimBonusDto } from './dto/claim-bonus.dto';
import { ConsumeBonusDto, ConsumeBonusResponseDto, ReverseConsumptionDto, ReverseConsumptionResponseDto } from './dto/consume-bonus.dto';
import { CreateDepositWageringDto, DepositWageringResponseDto } from './dto/deposit-wagering.dto';
import { WithdrawalEligibilityResponseDto } from './dto/withdrawal-eligibility.dto';
import { DepositWagering, DepositWageringStatus } from './entities/deposit-wagering.entity';
import { BonusConsumptionLog } from './entities/bonus-consumption-log.entity';
import { KafkaService } from '../../shared/kafka/kafka.service';
import { AbusePreventionService } from '../abuse-prevention/abuse-prevention.service';
import { BonusAuditService } from '../audit/audit.service';
import { BonusAuditAction } from '../audit/entities/audit-log.entity';
import { normalizePlayerId } from '../../common/utils/player-id.util';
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
    @InjectRepository(DepositWagering)
    private depositWageringRepo: Repository<DepositWagering>,
    @InjectRepository(BonusConsumptionLog)
    private consumptionLogRepo: Repository<BonusConsumptionLog>,
    private eventEmitter: EventEmitter2,
    @Optional() private kafkaService?: KafkaService,
    @Optional() @Inject(forwardRef(() => AbusePreventionService))
    private abusePreventionService?: AbusePreventionService,
    @Optional() private auditService?: BonusAuditService,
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

    this.auditService?.log({
      tenantId,
      action: BonusAuditAction.BONUS_CREATED,
      bonusId: bonus.id,
      newState: { type: bonus.type, amount: bonus.amount, status: bonus.status },
      description: `Bonus created: ${bonus.name} (${bonus.type})`,
    }).catch(err => this.logger.error(`Audit log failed: ${err.message}`));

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
   * If a DRAFT bonus is updated without an explicit status, it transitions to ACTIVE.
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

    // If bonus is in DRAFT and no explicit status was provided, activate it on save
    if (bonus.status === BonusStatus.DRAFT && updates.status === undefined) {
      updates.status = BonusStatus.ACTIVE;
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

    this.auditService?.log({
      tenantId,
      action: BonusAuditAction.BONUS_ACTIVATED,
      bonusId: saved.id,
      previousState: { status: 'INACTIVE' },
      newState: { status: 'ACTIVE' },
      description: `Bonus activated: ${saved.name}`,
    }).catch(err => this.logger.error(`Audit log failed: ${err.message}`));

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

    // Normalize player ID to ensure consistent format
    dto.playerId = normalizePlayerId(dto.playerId);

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

    // playerTenantId is required for player-related lookups
    if (!dto.playerTenantId) {
      throw new BadRequestException('Player tenant ID is required');
    }
    const playerLookupTenantId = dto.playerTenantId;

    // Check if player already has this bonus (not cancelled/expired/forfeited)
    const existingClaim = await this.playerBonusRepo.findOne({
      where: {
        tenantId: playerLookupTenantId,
        playerId: dto.playerId,
        bonusId: dto.bonusId,
        status: Not(In([PlayerBonusStatus.CANCELLED, PlayerBonusStatus.EXPIRED, PlayerBonusStatus.FORFEITED])),
      },
    });

    if (existingClaim) {
      throw new ConflictException('Player already has this bonus');
    }

    // ANTI-STACKING: Use a serializable transaction to prevent race conditions
    // where concurrent claims both pass the check before either is saved.
    // Also exempt zero-amount promotional bonuses (bonusAmount=0 AND wageringRequired=0)
    // from blocking real bonus claims, as they are promotional flags not real monetary bonuses.
    if (!bonus.stackable) {
      const activeBonuses = await this.playerBonusRepo.find({
        where: {
          tenantId: playerLookupTenantId,
          playerId: dto.playerId,
          status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
        },
        relations: ['bonus'],
      });

      // Filter out zero-amount promotional bonuses (e.g., Cricket Special, Monthly Loyalty Reward)
      // These are promotional flags that don't conflict with real monetary bonuses
      const realActiveBonuses = activeBonuses.filter(pb => {
        const amount = Number(pb.bonusAmount) || 0;
        const wagering = Number(pb.wageringRequired) || 0;
        return amount > 0 || wagering > 0;
      });

      if (realActiveBonuses.length > 0) {
        const activeNames = realActiveBonuses.map(b => b.bonus?.name || b.bonusId).join(', ');
        this.logger.warn(
          `Anti-stacking blocked: Player ${dto.playerId} has ${realActiveBonuses.length} active bonus(es): ${activeNames}`,
        );
        throw new BadRequestException(
          `Cannot claim bonus while another bonus is active. Complete or forfeit your current bonus first.`,
        );
      }
    }

    // ABUSE PREVENTION: Additional abuse detection if service available
    if (this.abusePreventionService) {
      const stackingCheck = await this.abusePreventionService.canClaimBonus(dto.playerId, playerLookupTenantId);
      if (!stackingCheck.isValid) {
        throw new BadRequestException(stackingCheck.reason);
      }
    }

    // Check eligibility criteria
    const eligibility = await this.checkEligibility(playerLookupTenantId, dto.playerId, bonus, dto.depositAmount);
    if (!eligibility.eligible) {
      throw new BadRequestException(eligibility.reason);
    }

    let bonusAmount: number;

    // TOURNAMENT bonuses: distribute from prize pool, not give full amount to each player
    if (bonus.type === BonusType.TOURNAMENT) {
      bonusAmount = this.calculateTournamentPrizeAmount(bonus, dto);
      if (bonusAmount <= 0) {
        throw new BadRequestException('Tournament prize pool exhausted');
      }
    } else {
      bonusAmount = this.calculateBonusAmount(bonus, dto.depositAmount);
    }

    const wageringRequired = ((dto.depositAmount || 0) + bonusAmount) * bonus.wageringMultiplier;
    const expiresAt = dayjs().add(bonus.validityDays, 'day').toDate();

    // Use a SERIALIZABLE transaction to atomically check for existing active bonuses
    // AND save the new one. This prevents race conditions where two concurrent claims
    // both pass the anti-stacking check before either is committed.
    const savedPlayerBonus = await this.bonusRepo.manager.transaction(
      'SERIALIZABLE',
      async (manager) => {
        // Re-check anti-stacking inside the transaction to prevent race conditions
        if (!bonus.stackable) {
          const concurrentActive = await manager.find(PlayerBonus, {
            where: {
              tenantId: playerLookupTenantId,
              playerId: dto.playerId,
              status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
            },
            relations: ['bonus'],
          });

          const realConcurrentActive = concurrentActive.filter(pb => {
            const amt = Number(pb.bonusAmount) || 0;
            const wag = Number(pb.wageringRequired) || 0;
            return amt > 0 || wag > 0;
          });

          if (realConcurrentActive.length > 0) {
            throw new BadRequestException(
              `Cannot claim bonus while another bonus is active. Complete or forfeit your current bonus first.`,
            );
          }
        }

        const playerBonus = manager.create(PlayerBonus, {
          tenantId: playerLookupTenantId,
          playerId: dto.playerId,
          bonusId: bonus.id,
          bonusAmount,
          wageringRequired,
          bonusBalance: bonusAmount,
          freeSpinsRemaining: bonus.freeSpinsCount,
          expiresAt,
          status: PlayerBonusStatus.ACTIVE,
          activatedAt: new Date(),
          ...(dto.depositTransactionId && {
            metadata: { depositTransactionId: dto.depositTransactionId },
          }),
        });

        // TOURNAMENT: atomically save player bonus + claim from prize pool
        if (bonus.type === BonusType.TOURNAMENT) {
          try {
            await manager.save(playerBonus);
          } catch (err: any) {
            if (err?.code === '23505') {
              throw new ConflictException('Player already has this bonus');
            }
            throw err;
          }

          const claimResult = await manager
            .createQueryBuilder()
            .update(Bonus)
            .set({
              prizePoolClaimed: () => `"prizePoolClaimed" + :bonusAmount`,
            })
            .setParameter('bonusAmount', bonusAmount)
            .where('id = :id AND ("amount" - "prizePoolClaimed") >= :bonusAmount', {
              id: bonus.id,
              bonusAmount,
            })
            .execute();

          if (!claimResult.affected || claimResult.affected === 0) {
            throw new BadRequestException('Tournament prize pool exhausted');
          }

          this.logger.log(
            `Tournament prize claimed: ${bonusAmount} from bonus ${bonus.id} for player ${dto.playerId} (pool remaining: ${Number(bonus.amount) - Number(bonus.prizePoolClaimed) - bonusAmount})`,
          );
        } else {
          try {
            await manager.save(playerBonus);
          } catch (err: any) {
            if (err?.code === '23505') {
              throw new ConflictException('Player already has this bonus');
            }
            throw err;
          }
        }

        return playerBonus;
      },
    );

    this.eventEmitter.emit('bonus.claimed', {
      playerBonusId: savedPlayerBonus.id,
      playerId: dto.playerId,
      bonusId: bonus.id,
      amount: bonusAmount,
      tenantId: playerLookupTenantId,
    });

    // Publish to Kafka with player's tenant
    try {
      await this.kafkaService?.publishBonusClaimed({
        playerId: dto.playerId,
        bonusId: bonus.id,
        playerBonusId: savedPlayerBonus.id,
        amount: bonusAmount,
        tenantId: playerLookupTenantId,
      });
    } catch (err) {
      this.logger.error(`Failed to publish bonus claimed event: ${err.message}`, err.stack);
    }

    this.auditService?.logBonusEvent(
      playerLookupTenantId,
      BonusAuditAction.BONUS_ACTIVATED,
      dto.playerId,
      bonus.id,
      {
        previousState: { status: 'NONE' },
        newState: { status: PlayerBonusStatus.ACTIVE, bonusAmount, wageringRequired },
        amount: bonusAmount,
        description: `Bonus claimed: ${bonus.name} (${bonus.type}) - amount: ${bonusAmount}`,
      },
    ).catch(err => this.logger.error(`Audit log failed: ${err.message}`));

    return savedPlayerBonus;
  }

  /**
   * Get player bonuses - tenant-scoped
   */
  async getPlayerBonuses(tenantId: string, playerId: string, filters?: PlayerBonusFilters): Promise<PlayerBonus[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const normalized = normalizePlayerId(playerId);
    const query = this.playerBonusRepo
      .createQueryBuilder('pb')
      .leftJoinAndSelect('pb.bonus', 'bonus')
      .where('pb.tenantId = :tenantId', { tenantId })
      .andWhere('pb.playerId = :playerId', { playerId: normalized });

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

    const normalized = normalizePlayerId(playerId);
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
        playerId: normalized,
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
    const normalized = normalizePlayerId(playerId);
    const playerBonus = await this.playerBonusRepo.findOne({
      where: { id: playerBonusId, playerId: normalized, tenantId },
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
    try {
      await this.kafkaService?.publishBonusForfeited({ playerId, playerBonusId, tenantId });
    } catch (err) {
      this.logger.error(`Failed to publish bonus forfeited event: ${err.message}`, err.stack);
    }

    this.auditService?.logBonusEvent(
      tenantId,
      BonusAuditAction.BONUS_FORFEITED,
      playerId,
      playerBonus.bonusId,
      {
        previousState: { status: playerBonus.status, bonusBalance: playerBonus.bonusBalance },
        newState: { status: PlayerBonusStatus.FORFEITED, bonusBalance: 0 },
        description: `Bonus forfeited by player`,
      },
    ).catch(err => this.logger.error(`Audit log failed: ${err.message}`));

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

  async findPlayerBonusByDepositTransaction(
    tenantId: string, playerId: string, bonusId: string, transactionId: string,
  ): Promise<PlayerBonus | null> {
    return this.playerBonusRepo
      .createQueryBuilder('pb')
      .where('pb.tenantId = :tenantId', { tenantId })
      .andWhere('pb.playerId = :playerId', { playerId: normalizePlayerId(playerId) })
      .andWhere('pb.bonusId = :bonusId', { bonusId })
      .andWhere("pb.metadata->>'depositTransactionId' = :transactionId", { transactionId })
      .getOne();
  }

  private async checkEligibility(
    tenantId: string,
    playerId: string,
    bonus: Bonus,
    depositAmount?: number,
  ): Promise<{ eligible: boolean; reason?: string }> {
    // Count only real active bonuses (exclude zero-amount promotional flags)
    const allActiveBonuses = await this.playerBonusRepo.find({
      where: {
        tenantId,
        playerId,
        status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
      },
    });

    const realActiveBonuses = allActiveBonuses.filter(pb => {
      const amount = Number(pb.bonusAmount) || 0;
      const wagering = Number(pb.wageringRequired) || 0;
      return amount > 0 || wagering > 0;
    });

    // MAX_ACTIVE_BONUSES_PER_PLAYER controls how many real bonuses a player can have.
    // Default is 1 to enforce anti-stacking. Only increase for specific business rules.
    const maxActive = parseInt(process.env.MAX_ACTIVE_BONUSES_PER_PLAYER || '1');
    if (realActiveBonuses.length >= maxActive) {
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

  /**
   * Calculate tournament prize amount for a specific player.
   * Uses eligibilityCriteria.prizeDistribution for rank-based prizes,
   * or eligibilityCriteria.perPlayerAmount for equal distribution,
   * or falls back to equal split of prize pool among maxPlayersCount.
   */
  private calculateTournamentPrizeAmount(
    bonus: Bonus,
    dto: ClaimBonusDto & { playerId: string },
  ): number {
    const totalPool = Number(bonus.amount) || 0;
    const claimed = Number(bonus.prizePoolClaimed) || 0;
    const remaining = totalPool - claimed;

    if (remaining <= 0) {
      return 0;
    }

    const criteria = bonus.eligibilityCriteria || {};

    // Option 1: Rank-based prize distribution from eligibilityCriteria
    // e.g., prizeDistribution: [{ rank: 1, amount: 500000 }, { rank: 2, amount: 300000 }, ...]
    if (criteria.prizeDistribution && Array.isArray(criteria.prizeDistribution)) {
      const playerRank = dto.depositAmount; // rank passed via depositAmount field for tournaments
      const prizeEntry = criteria.prizeDistribution.find(
        (p: { rank: number; amount: number }) => p.rank === playerRank,
      );
      if (prizeEntry) {
        return Math.min(prizeEntry.amount, remaining);
      }
    }

    // Option 2: Fixed per-player amount
    if (criteria.perPlayerAmount) {
      return Math.min(Number(criteria.perPlayerAmount), remaining);
    }

    // Option 3: Equal split among maxPlayersCount
    if (bonus.maxPlayersCount && bonus.maxPlayersCount > 0) {
      const perPlayer = Math.floor(totalPool / bonus.maxPlayersCount);
      return Math.min(perPlayer, remaining);
    }

    // Fallback: prevent giving full pool - require explicit configuration
    this.logger.warn(
      `Tournament bonus ${bonus.id} has no prize distribution config. Blocking full pool allocation.`,
    );
    return 0;
  }

  async consumeBonus(dto: ConsumeBonusDto): Promise<ConsumeBonusResponseDto> {
    const normalized = normalizePlayerId(dto.playerId);

    // IDEMPOTENCY: Check if this betId was already processed
    if (dto.betId) {
      const existingLog = await this.consumptionLogRepo.findOne({
        where: { betId: dto.betId },
      });
      if (existingLog) {
        this.logger.log(`Duplicate consumeBonus for betId=${dto.betId}, returning cached result`);
        return {
          bonusDeducted: Number(existingLog.bonusDeducted),
          realMoneyNeeded: Number(existingLog.realMoneyNeeded),
          bonusBalanceAfter: Number(existingLog.bonusBalanceAfter),
          playerBonusId: existingLog.playerBonusId || undefined,
          wageringContribution: Number(existingLog.wageringContribution),
        };
      }
    }

    // Find active bonuses for player, ordered by creation date (FIFO)
    const activeBonuses = await this.playerBonusRepo.find({
      where: {
        tenantId: dto.tenantId,
        playerId: normalized,
        status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
      },
      relations: ['bonus'],
      order: { createdAt: 'ASC' }, // FIFO - oldest first
    });

    // No active bonus - all from real money
    if (!activeBonuses.length) {
      return {
        bonusDeducted: 0,
        realMoneyNeeded: dto.amount,
        bonusBalanceAfter: 0,
        wageringContribution: dto.amount,
      };
    }

    // Use first (oldest) bonus with available balance
    const playerBonus = activeBonuses.find(b => Number(b.bonusBalance) > 0);

    if (!playerBonus) {
      return {
        bonusDeducted: 0,
        realMoneyNeeded: dto.amount,
        bonusBalanceAfter: 0,
        wageringContribution: dto.amount,
      };
    }

    const currentBalance = Number(playerBonus.bonusBalance);
    const bonusToDeduct = Math.min(currentBalance, dto.amount);
    const realMoneyNeeded = dto.amount - bonusToDeduct;
    const newBalance = currentBalance - bonusToDeduct;

    // Atomic decrement with pessimistic locking (parameterized to prevent SQL injection)
    const updateResult = await this.playerBonusRepo
      .createQueryBuilder()
      .update(PlayerBonus)
      .set({
        bonusBalance: () => `"bonusBalance" - :bonusToDeduct`,
        status: PlayerBonusStatus.WAGERING,
      })
      .setParameter('bonusToDeduct', bonusToDeduct)
      .where('id = :id AND "bonusBalance" >= :amount', {
        id: playerBonus.id,
        amount: bonusToDeduct,
      })
      .execute();

    // If affected===0, a concurrent request already consumed the balance - skip this bonus
    if (!updateResult.affected) {
      this.logger.warn(`Concurrent consumption: bonus ${playerBonus.id} balance already consumed for betId=${dto.betId}`);
      return {
        bonusDeducted: 0,
        realMoneyNeeded: dto.amount,
        bonusBalanceAfter: 0,
        wageringContribution: dto.amount,
      };
    }

    // Calculate wagering contribution based on game type
    const contributionRate = this.getGameContributionRate(dto.gameType, playerBonus.bonus?.gameContributions);
    const wageringContribution = (dto.amount * contributionRate) / 100;

    // Re-fetch to get actual balance after update
    const updated = await this.playerBonusRepo.findOne({ where: { id: playerBonus.id } });

    const result: ConsumeBonusResponseDto = {
      bonusDeducted: bonusToDeduct,
      realMoneyNeeded,
      bonusBalanceAfter: Number(updated?.bonusBalance) || newBalance,
      playerBonusId: playerBonus.id,
      wageringContribution,
    };

    // Log consumption for idempotency
    if (dto.betId) {
      try {
        await this.consumptionLogRepo.save(this.consumptionLogRepo.create({
          betId: dto.betId,
          tenantId: dto.tenantId,
          playerId: normalized,
          bonusDeducted: result.bonusDeducted,
          realMoneyNeeded: result.realMoneyNeeded,
          bonusBalanceAfter: result.bonusBalanceAfter,
          playerBonusId: result.playerBonusId,
          wageringContribution: result.wageringContribution,
        }));
      } catch (err) {
        // Unique constraint violation means a concurrent request already logged this betId
        if (err?.code === '23505') {
          this.logger.warn(`Concurrent duplicate betId=${dto.betId}, returning computed result`);
        } else {
          this.logger.error(`Failed to save consumption log for betId=${dto.betId}`, err?.stack);
        }
      }
    }

    // Audit log for wagering contribution
    if (result.bonusDeducted > 0) {
      this.auditService?.logWageringEvent(
        dto.tenantId,
        BonusAuditAction.WAGERING_CONTRIBUTION,
        normalized,
        playerBonus.bonusId,
        {
          wageredAmount: dto.amount,
          contributionAmount: wageringContribution,
          gameId: dto.gameType,
          transactionId: dto.betId,
        },
      ).catch(err => this.logger.error(`Audit log failed: ${err.message}`));
    }

    return result;
  }

  /**
   * Reverse a bonus consumption when a bet fails after bonus was already consumed.
   * Credits back the bonusDeducted amount to the player's bonus balance.
   */
  async reverseConsumption(dto: ReverseConsumptionDto): Promise<ReverseConsumptionResponseDto> {
    const normalized = normalizePlayerId(dto.playerId);

    // Idempotency: check if this betId was already reversed
    const consumptionLog = await this.consumptionLogRepo.findOne({
      where: { betId: dto.betId },
    });

    if (!consumptionLog) {
      this.logger.warn(`No consumption log found for betId=${dto.betId}, nothing to reverse`);
      return { reversed: false, amountCredited: 0 };
    }

    // If already reversed (bonusDeducted set to 0), return idempotent response
    if (Number(consumptionLog.bonusDeducted) === 0) {
      this.logger.log(`Consumption for betId=${dto.betId} already reversed`);
      return { reversed: true, amountCredited: 0, bonusBalanceAfter: Number(consumptionLog.bonusBalanceAfter) };
    }

    const playerBonusId = dto.playerBonusId || consumptionLog.playerBonusId;
    const amountToCredit = Math.min(dto.bonusDeducted, Number(consumptionLog.bonusDeducted));

    if (!playerBonusId || amountToCredit <= 0) {
      this.logger.warn(`Cannot reverse consumption for betId=${dto.betId}: no playerBonusId or zero amount`);
      return { reversed: false, amountCredited: 0 };
    }

    // Atomic increment: credit back the bonus balance
    await this.playerBonusRepo
      .createQueryBuilder()
      .update(PlayerBonus)
      .set({
        bonusBalance: () => `"bonusBalance" + :amountToCredit`,
      })
      .setParameter('amountToCredit', amountToCredit)
      .where('id = :id', { id: playerBonusId })
      .execute();

    // Mark consumption log as reversed (set bonusDeducted to 0)
    await this.consumptionLogRepo.update(consumptionLog.id, {
      bonusDeducted: 0,
    });

    // Fetch updated balance
    const updated = await this.playerBonusRepo.findOne({ where: { id: playerBonusId } });
    const bonusBalanceAfter = Number(updated?.bonusBalance) || 0;

    this.logger.log(
      `Reversed bonus consumption for betId=${dto.betId}: credited ${amountToCredit} back to playerBonus ${playerBonusId} (reason: ${dto.reason})`,
    );

    return { reversed: true, amountCredited: amountToCredit, bonusBalanceAfter };
  }

  private getGameContributionRate(gameType?: string, customContributions?: Record<string, number>): number {
    const defaultRates: Record<string, number> = {
      SLOT: 100,
      slots: 100,
      TABLE: 10,
      'table-games': 10,
      LIVE: 10,
      'live-casino': 10,
    };

    if (gameType && customContributions?.[gameType.toLowerCase()]) {
      return customContributions[gameType.toLowerCase()];
    }

    return defaultRates[gameType || 'SLOT'] || 100;
  }

  /**
   * Get active bonus balance for a player
   */
  async getActiveBonusBalance(tenantId: string, playerId: string): Promise<{ bonusBalance: number; playerBonusId?: string } | null> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const normalized = normalizePlayerId(playerId);
    const activeBonus = await this.playerBonusRepo.findOne({
      where: {
        tenantId,
        playerId: normalized,
        status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
      },
      order: { createdAt: 'ASC' },
    });

    if (!activeBonus || Number(activeBonus.bonusBalance) <= 0) {
      return null;
    }

    return {
      bonusBalance: Number(activeBonus.bonusBalance),
      playerBonusId: activeBonus.id,
    };
  }

  /**
   * Create deposit wagering record for AML 1x wagering requirement
   */
  async createDepositWagering(dto: CreateDepositWageringDto): Promise<DepositWageringResponseDto> {
    // Check if deposit already tracked (idempotency)
    const existing = await this.depositWageringRepo.findOne({
      where: { depositId: dto.depositId },
    });

    if (existing) {
      return {
        depositWageringId: existing.id,
        wageringRequired: Number(existing.wageringRequired),
      };
    }

    const wageringRequired = dto.amount; // 1x multiplier

    const normalizedPlayerId = normalizePlayerId(dto.playerId);

    const depositWagering = this.depositWageringRepo.create({
      tenantId: dto.tenantId,
      playerId: normalizedPlayerId,
      depositId: dto.depositId,
      depositAmount: dto.amount,
      wageringRequired,
      wageringCompleted: 0,
      currency: dto.currency,
      status: DepositWageringStatus.PENDING,
    });

    await this.depositWageringRepo.save(depositWagering);

    return {
      depositWageringId: depositWagering.id,
      wageringRequired,
    };
  }

  /**
   * Check if player is eligible for withdrawal
   * Checks both active bonus wagering and deposit wagering (1x AML)
   */
  async checkWithdrawalEligibility(tenantId: string, playerId: string): Promise<WithdrawalEligibilityResponseDto> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const normalized = normalizePlayerId(playerId);
    // Check for active bonuses with incomplete wagering
    const activeBonuses = await this.playerBonusRepo.find({
      where: {
        tenantId,
        playerId: normalized,
        status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
      },
    });

    for (const bonus of activeBonuses) {
      const wageringRequired = Number(bonus.wageringRequired);
      const wageringCompleted = Number(bonus.wageringCompleted);

      if (wageringCompleted < wageringRequired) {
        return {
          canWithdraw: false,
          reason: 'Complete wagering requirement before withdrawal',
          activeBonus: {
            id: bonus.id,
            wageringRequired,
            wageringCompleted,
            wageringRemaining: wageringRequired - wageringCompleted,
          },
        };
      }
    }

    // Check for pending deposit wagering (1x AML)
    const pendingDeposits = await this.depositWageringRepo.find({
      where: {
        tenantId,
        playerId: normalized,
        status: DepositWageringStatus.PENDING,
      },
    });

    if (pendingDeposits.length > 0) {
      const totalRequired = pendingDeposits.reduce((sum, d) => sum + Number(d.wageringRequired), 0);
      const totalCompleted = pendingDeposits.reduce((sum, d) => sum + Number(d.wageringCompleted), 0);

      if (totalCompleted < totalRequired) {
        return {
          canWithdraw: false,
          reason: 'Wager deposit amount before withdrawal',
          depositWagering: {
            required: totalRequired,
            completed: totalCompleted,
            remaining: totalRequired - totalCompleted,
          },
        };
      }
    }

    return { canWithdraw: true };
  }
}
