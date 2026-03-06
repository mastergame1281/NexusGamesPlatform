import { Injectable, NotFoundException, BadRequestException, InternalServerErrorException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, MoreThan } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Player, PlayerStatus } from './entities/player.entity';
import { UpdatePlayerDto } from './dto/update-player.dto';
import { ResponsibleGamingLimitsDto, SelfExclusionDto } from './dto/responsible-gaming.dto';
import { Wallet } from '../wallet/entities/wallet.entity';
import { Transaction, TransactionType } from '../transaction/entities/transaction.entity';
import { KafkaService } from '../../shared/kafka/kafka.service';
import { SessionService } from '../session/session.service';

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
  tenantId?: string; // For multi-tenant filtering
}

@Injectable()
export class PlayerService {
  private readonly logger = new Logger(PlayerService.name);

  constructor(
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
    @InjectRepository(Wallet)
    private walletRepo: Repository<Wallet>,
    @InjectRepository(Transaction)
    private transactionRepo: Repository<Transaction>,
    private kafkaService: KafkaService,
    private sessionService: SessionService,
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

    // Tenant filtering - critical for multi-tenant data isolation
    if (filters.tenantId) {
      queryBuilder.andWhere('player.tenantId = :tenantId', { tenantId: filters.tenantId });
    }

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

  async findOne(id: string, tenantId?: string): Promise<Player> {
    const where: any = { id };
    if (tenantId) where.tenantId = tenantId;
    const player = await this.playerRepo.findOne({ where });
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

  async updateStatus(id: string, status: 'ACTIVE' | 'SUSPENDED' | 'BANNED', reason?: string): Promise<Player> {
    const player = await this.findOne(id);

    player.status = status as PlayerStatus;
    if (reason) {
      player.metadata = {
        ...player.metadata,
        statusChangeReason: reason,
        statusChangedAt: new Date().toISOString(),
      };
    }

    await this.playerRepo.save(player);
    this.logger.log(`Player ${id} status changed to ${status}${reason ? `: ${reason}` : ''}`);
    return player;
  }

  async suspend(id: string): Promise<Player> {
    const player = await this.updateStatus(id, 'SUSPENDED');
    await this.sessionService.terminateActiveSessions(id);
    return player;
  }

  async activate(id: string): Promise<Player> {
    return this.updateStatus(id, 'ACTIVE');
  }

  /**
   * Manually verify player email/phone (admin action)
   */
  async verifyPlayer(
    id: string,
    verifyEmail: boolean,
    verifyPhone: boolean,
    adminId: string,
  ): Promise<Player> {
    const player = await this.findOne(id);

    const updates: Partial<Player> = {};
    const verifications: string[] = [];

    if (verifyEmail) {
      updates.emailVerified = true;
      verifications.push('email');
    }
    if (verifyPhone) {
      updates.phoneVerified = true;
      verifications.push('phone');
    }

    if (Object.keys(updates).length === 0) {
      throw new BadRequestException('Must specify at least one verification type');
    }

    // Add audit info to metadata
    updates.metadata = {
      ...player.metadata,
      manualVerification: {
        verifiedBy: adminId,
        verifiedAt: new Date().toISOString(),
        types: verifications,
      },
    };

    await this.playerRepo.update(id, updates);
    this.logger.log(`Player ${id} manually verified (${verifications.join(', ')}) by admin ${adminId}`);

    const updatedPlayer = await this.findOne(id);

    // Publish Kafka event for money-matrix and other services
    // Note: Using 'player.verified' to match money-matrix subscription
    this.kafkaService.publish(
      'player.verified',
      {
        eventType: 'player.verified',
        playerId: updatedPlayer.id,
        tenantId: updatedPlayer.tenantId,
        emailVerified: updatedPlayer.emailVerified,
        phoneVerified: updatedPlayer.phoneVerified,
        kycVerified: updatedPlayer.kycVerified,
        verifiedBy: adminId,
        verificationType: 'manual',
        verifications,
      },
      updatedPlayer.id,
    );

    return updatedPlayer;
  }

  async delete(id: string): Promise<void> {
    await this.playerRepo.update(id, { deletedAt: new Date() });
  }

  async resetPassword(id: string, newPassword: string, adminId: string): Promise<void> {
    const player = await this.findOne(id);
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.playerRepo.update(id, { password: hashedPassword });
    this.logger.log(`Password reset for player ${id} by admin ${adminId}`);
  }

  async getPlayerWallets(playerId: string): Promise<Wallet[]> {
    await this.findOne(playerId);
    return this.walletRepo.find({ where: { playerId } });
  }

  async getLimits(playerId: string) {
    const player = await this.findOne(playerId);
    return {
      playerId,
      limits: player.responsibleGamingLimits || {},
      status: player.status,
      selfExcludedUntil: player.responsibleGamingLimits?.selfExclusionUntil,
      coolingOffUntil: player.responsibleGamingLimits?.coolingOffPeriod,
    };
  }

  async updateLimits(playerId: string, dto: ResponsibleGamingLimitsDto) {
    const player = await this.findOne(playerId);
    const currentLimits = player.responsibleGamingLimits || {};

    // Enforce cooling-off: reject if any limit value is being increased
    const limitKeys = ['dailyDepositLimit', 'weeklyDepositLimit', 'monthlyDepositLimit', 'dailyLossLimit', 'weeklyLossLimit', 'monthlyLossLimit', 'sessionTimeLimit'] as const;
    for (const key of limitKeys) {
      const newVal = (dto as any)[key];
      const oldVal = (currentLimits as any)[key];
      if (newVal !== undefined && oldVal !== undefined && newVal > oldVal) {
        throw new BadRequestException('Limit increases require a 24-hour cooling-off period. Please use the responsible gaming limits endpoint.');
      }
    }

    const newLimits = {
      ...currentLimits,
      ...dto,
      updatedAt: new Date().toISOString(),
    };

    await this.playerRepo.update(playerId, {
      responsibleGamingLimits: newLimits,
    });

    this.logger.log(`Updated limits for player ${playerId}`);
    return this.getLimits(playerId);
  }

  async checkDepositLimit(playerId: string, amount: number) {
    const player = await this.findOne(playerId);
    const limits = player.responsibleGamingLimits || {};

    if (player.status === PlayerStatus.SELF_EXCLUDED) {
      return {
        allowed: false,
        reason: 'Player is self-excluded',
      };
    }

    if (limits.selfExclusionUntil && new Date(limits.selfExclusionUntil) > new Date()) {
      return {
        allowed: false,
        reason: `Self-excluded until ${limits.selfExclusionUntil}`,
      };
    }

    if (limits.coolingOffPeriod && new Date(limits.coolingOffPeriod) > new Date()) {
      return {
        allowed: false,
        reason: `Cooling-off period until ${limits.coolingOffPeriod}`,
      };
    }

    const wallets = await this.walletRepo.find({ where: { playerId } });
    const walletIds = wallets.map(w => w.id);

    if (walletIds.length === 0) {
      return { allowed: true, remainingDaily: limits.dailyDepositLimit, remainingWeekly: limits.weeklyDepositLimit, remainingMonthly: limits.monthlyDepositLimit };
    }

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const deposits = await this.transactionRepo
      .createQueryBuilder('t')
      .select('SUM(t.amount)', 'total')
      .addSelect(`SUM(CASE WHEN t.created_at >= :startOfDay THEN t.amount ELSE 0 END)`, 'daily')
      .addSelect(`SUM(CASE WHEN t.created_at >= :startOfWeek THEN t.amount ELSE 0 END)`, 'weekly')
      .addSelect(`SUM(CASE WHEN t.created_at >= :startOfMonth THEN t.amount ELSE 0 END)`, 'monthly')
      .where('t.wallet_id IN (:...walletIds)', { walletIds })
      .andWhere('t.type = :type', { type: TransactionType.DEPOSIT })
      .andWhere('t.status = :status', { status: 'COMPLETED' })
      .setParameters({ startOfDay, startOfWeek, startOfMonth })
      .getRawOne();

    const dailyUsed = parseFloat(deposits?.daily) || 0;
    const weeklyUsed = parseFloat(deposits?.weekly) || 0;
    const monthlyUsed = parseFloat(deposits?.monthly) || 0;

    const remainingDaily = limits.dailyDepositLimit ? limits.dailyDepositLimit - dailyUsed : null;
    const remainingWeekly = limits.weeklyDepositLimit ? limits.weeklyDepositLimit - weeklyUsed : null;
    const remainingMonthly = limits.monthlyDepositLimit ? limits.monthlyDepositLimit - monthlyUsed : null;

    let allowed = true;
    let reason: string | undefined;

    if (remainingDaily !== null && amount > remainingDaily) {
      allowed = false;
      reason = `Exceeds daily limit. Remaining: ${remainingDaily}`;
    } else if (remainingWeekly !== null && amount > remainingWeekly) {
      allowed = false;
      reason = `Exceeds weekly limit. Remaining: ${remainingWeekly}`;
    } else if (remainingMonthly !== null && amount > remainingMonthly) {
      allowed = false;
      reason = `Exceeds monthly limit. Remaining: ${remainingMonthly}`;
    }

    return {
      allowed,
      remainingDaily,
      remainingWeekly,
      remainingMonthly,
      reason,
    };
  }

  async selfExclude(playerId: string, dto: SelfExclusionDto) {
    const player = await this.findOne(playerId);

    const limits = {
      ...player.responsibleGamingLimits,
      selfExclusionUntil: dto.until ? new Date(dto.until) : undefined,
      coolingOffPeriod: dto.coolingOffUntil ? new Date(dto.coolingOffUntil) : undefined,
    };

    player.status = dto.until ? PlayerStatus.SELF_EXCLUDED : player.status;
    player.responsibleGamingLimits = limits;
    player.metadata = {
      ...player.metadata,
      selfExclusionReason: dto.reason,
      selfExcludedAt: new Date().toISOString(),
    };

    await this.playerRepo.save(player);
    await this.sessionService.terminateActiveSessions(playerId);

    this.logger.warn(`Player ${playerId} self-excluded until ${dto.until || 'indefinite'}`);
    return player;
  }

  async freeze(playerId: string, reason: string) {
    const player = await this.findOne(playerId);

    player.status = PlayerStatus.SUSPENDED;
    player.metadata = {
      ...player.metadata,
      frozenReason: reason,
      frozenAt: new Date().toISOString(),
    };

    await this.playerRepo.save(player);

    this.logger.warn(`Player ${playerId} frozen: ${reason}`);
    return player;
  }

  // ---------------------------------------------------------------------------
  // Account Number (MobCash / NativePay integration)
  // Format: 8 digits — prefix '1', 5-digit sequential, 1 Luhn check digit
  // Example: 10000127  (seq=00001, check=7)
  // ---------------------------------------------------------------------------

  /**
   * Calculate the Luhn check digit for the given digit string.
   * The string should contain all digits except the final check digit.
   */
  calculateLuhnCheckDigit(partial: string): string {
    const digits = partial.split('').map(Number);
    const len = digits.length;
    let total = 0;
    for (let i = 0; i < len; i++) {
      let d = digits[i];
      // Double every second digit from the right (positions at even distance from the end)
      if ((len - i) % 2 === 0) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      total += d;
    }
    return String((10 - (total % 10)) % 10);
  }

  /**
   * Generate the next sequential account number for the given tenant.
   * Scans existing account numbers within the tenant to find the highest
   * sequential value used, then increments.
   *
   * Thread safety: relies on DB unique constraint to retry on collision.
   */
  async generateAccountNumber(tenantId: string): Promise<string> {
    // Find the highest existing account number for this tenant
    const result = await this.playerRepo
      .createQueryBuilder('player')
      .select('MAX(player.accountNumber)', 'max')
      .where('player.tenantId = :tenantId', { tenantId })
      .andWhere('player.accountNumber IS NOT NULL')
      .getRawOne();

    let nextSeq = 1;
    if (result?.max) {
      // Extract the 5-digit sequential part (digits 2–6, 0-indexed 1–5)
      const seqPart = result.max.substring(1, 6);
      nextSeq = parseInt(seqPart, 10) + 1;
    }

    if (nextSeq > 99999) {
      throw new InternalServerErrorException('Account number sequence exhausted for tenant');
    }

    const partial = '1' + String(nextSeq).padStart(5, '0');
    const checkDigit = this.calculateLuhnCheckDigit(partial);
    return partial + checkDigit;
  }

  /**
   * Assign an account number to a player who does not yet have one.
   * Retries up to MAX_RETRIES times on unique constraint collisions from concurrent calls.
   */
  async assignAccountNumber(playerId: string, tenantId: string): Promise<Player> {
    const player = await this.findOne(playerId, tenantId);
    if (player.accountNumber) {
      this.logger.debug(`Player ${playerId} already has account number ${player.accountNumber}`);
      return player;
    }

    const MAX_RETRIES = 3;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const accountNumber = await this.generateAccountNumber(tenantId);
        await this.playerRepo.update(playerId, { accountNumber });
        this.logger.log(`Assigned account number ${accountNumber} to player ${playerId}`);
        return this.findOne(playerId, tenantId);
      } catch (error) {
        if (attempt === MAX_RETRIES) throw error;
        this.logger.warn(`Account number collision, retrying (${attempt}/${MAX_RETRIES})`);
      }
    }
    throw new InternalServerErrorException('Failed to assign account number');
  }

  /**
   * Look up a player by their 8-digit account number within a tenant.
   * Returns null immediately if the format is invalid (8 digits, prefix '1').
   */
  async findByAccountNumber(accountNumber: string, tenantId: string): Promise<Player | null> {
    if (!/^\d{8}$/.test(accountNumber) || accountNumber[0] !== '1') {
      return null;
    }
    return this.playerRepo.findOne({ where: { accountNumber, tenantId } });
  }
}
