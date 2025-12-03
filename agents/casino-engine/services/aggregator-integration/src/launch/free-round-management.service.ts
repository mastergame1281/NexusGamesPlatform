import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThanOrEqual } from 'typeorm';
import { FreeRound, FreeRoundStatus } from '../entities/free-round.entity';
import {
  ListFreeRoundsDto,
  CreateFreeRoundDto,
  CancelFreeRoundDto,
  BulkCreateFreeRoundDto,
  FreeRoundResponseDto,
  PaginatedFreeRoundsResponseDto,
} from './dto/free-round.dto';
import { GscFreeRoundService } from './gsc-freeround.service';
import { GameSyncService } from '../sync/game-sync.service';
import { KafkaService } from '../kafka/kafka.service';

@Injectable()
export class FreeRoundManagementService {
  private readonly logger = new Logger(FreeRoundManagementService.name);

  constructor(
    @InjectRepository(FreeRound)
    private freeRoundRepository: Repository<FreeRound>,
    private gscFreeRoundService: GscFreeRoundService,
    private gameSyncService: GameSyncService,
    private kafkaService: KafkaService,
  ) {}

  /**
   * List free rounds with pagination and filters
   */
  async findAll(
    query: ListFreeRoundsDto,
    tenantId?: string,
  ): Promise<PaginatedFreeRoundsResponseDto> {
    const {
      page = 0,
      limit = 20,
      status,
      playerId,
      gameId,
      providerCode,
      dateFrom,
      dateTo,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      search,
    } = query;

    const queryBuilder = this.freeRoundRepository.createQueryBuilder('fr');

    // Apply tenant filter if provided
    if (tenantId) {
      queryBuilder.andWhere('fr.tenantId = :tenantId', { tenantId });
    }

    // Apply filters
    if (status && status.length > 0) {
      queryBuilder.andWhere('fr.status IN (:...status)', { status });
    }

    if (playerId) {
      queryBuilder.andWhere('fr.playerId = :playerId', { playerId });
    }

    if (gameId) {
      queryBuilder.andWhere('fr.gameId = :gameId', { gameId });
    }

    if (providerCode) {
      queryBuilder.andWhere('fr.providerCode = :providerCode', { providerCode });
    }

    if (dateFrom) {
      queryBuilder.andWhere('fr.createdAt >= :dateFrom', {
        dateFrom: new Date(dateFrom),
      });
    }

    if (dateTo) {
      queryBuilder.andWhere('fr.createdAt <= :dateTo', {
        dateTo: new Date(dateTo),
      });
    }

    if (search) {
      queryBuilder.andWhere(
        '(fr.playerUsername ILIKE :search OR fr.gameName ILIKE :search OR fr.notes ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    // Apply sorting
    const sortColumn = `fr.${sortBy}`;
    queryBuilder.orderBy(sortColumn, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    // Get total count
    const total = await queryBuilder.getCount();

    // Apply pagination
    queryBuilder.skip(page * limit).take(limit);

    // Execute query
    const freeRounds = await queryBuilder.getMany();

    // Map to response DTO
    const data: FreeRoundResponseDto[] = freeRounds.map((fr) =>
      this.toResponseDto(fr),
    );

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get free rounds for a specific player
   */
  async findByPlayerId(
    playerId: string,
    query: ListFreeRoundsDto,
    tenantId?: string,
  ): Promise<PaginatedFreeRoundsResponseDto> {
    return this.findAll({ ...query, playerId }, tenantId);
  }

  /**
   * Get a single free round by ID
   */
  async findById(id: string, tenantId?: string): Promise<FreeRoundResponseDto> {
    const where: any = { id };
    if (tenantId) {
      where.tenantId = tenantId;
    }

    const freeRound = await this.freeRoundRepository.findOne({ where });

    if (!freeRound) {
      throw new NotFoundException(`Free round ${id} not found`);
    }

    return this.toResponseDto(freeRound);
  }

  /**
   * Create a new free round allocation
   */
  async create(
    dto: CreateFreeRoundDto,
    adminId: string,
    tenantId: string,
  ): Promise<FreeRoundResponseDto> {
    // Validate tenantId is a valid UUID
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(tenantId)) {
      throw new BadRequestException('tenantId must be a valid UUID. Please provide a valid tenant ID or authenticate with a valid token.');
    }

    // Validate dates
    const validFrom = new Date(dto.validFrom);
    const validUntil = new Date(dto.validUntil);
    const now = new Date();

    if (validFrom < now) {
      throw new BadRequestException('validFrom must be in the future or now');
    }

    if (validUntil <= validFrom) {
      throw new BadRequestException('validUntil must be after validFrom');
    }

    // Use gameId as game name (game lookup is optional and can be implemented later)
    const gameName = dto.gameId;
    const playerUsername = '';

    // TODO: Validate player exists and get username
    // This would call the player service
    // const player = await this.playerService.findById(dto.playerId);
    // if (!player || player.status !== 'ACTIVE') {
    //   throw new BadRequestException('Player not found or not active');
    // }
    // playerUsername = player.username;

    // Determine initial status
    const status = validFrom <= now ? FreeRoundStatus.ACTIVE : FreeRoundStatus.PENDING;

    // Create the free round record
    // Only set createdBy if it's a valid UUID (not 'system' placeholder)
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminId);

    const freeRound = this.freeRoundRepository.create({
      tenantId,
      playerId: dto.playerId,
      playerUsername,
      gameId: dto.gameId,
      gameName,
      providerCode: dto.providerCode,
      rounds: dto.rounds,
      usedRounds: 0,
      betLevel: dto.betLevel,
      betAmount: dto.betAmount,
      currency: dto.currency,
      status,
      validFrom,
      validUntil,
      createdBy: isValidUuid ? adminId : undefined,
      notes: dto.notes,
    });

    const saved = await this.freeRoundRepository.save(freeRound);

    // If provider is GSC, register with GSC API
    if (dto.providerCode.toUpperCase() === 'GSC' && status === FreeRoundStatus.ACTIVE) {
      try {
        const gscBonusCode = await this.registerWithGsc(saved);
        saved.gscReferenceId = gscBonusCode;
        await this.freeRoundRepository.save(saved);
      } catch (error) {
        this.logger.error(`Failed to register free round with GSC: ${error.message}`);
        // Don't fail the creation, GSC registration can be retried
        saved.metadata = { ...saved.metadata, gscRegistrationError: error.message };
        await this.freeRoundRepository.save(saved);
      }
    }

    // Publish Kafka event
    await this.publishEvent('aggregator.freeround.created', {
      id: saved.id,
      playerId: saved.playerId,
      gameId: saved.gameId,
      rounds: saved.rounds,
      status: saved.status,
      createdBy: adminId,
    });

    this.logger.log(`Created free round ${saved.id} for player ${dto.playerId}`);

    return this.toResponseDto(saved);
  }

  /**
   * Bulk create free rounds for multiple players
   */
  async bulkCreate(
    dto: BulkCreateFreeRoundDto,
    adminId: string,
    tenantId: string,
  ): Promise<{
    created: number;
    failed: number;
    freeRounds: FreeRoundResponseDto[];
    errors: Array<{ playerId: string; error: string }>;
  }> {
    const results: FreeRoundResponseDto[] = [];
    const errors: Array<{ playerId: string; error: string }> = [];

    for (const playerId of dto.playerIds) {
      try {
        const createDto: CreateFreeRoundDto = {
          playerId,
          gameId: dto.gameId,
          providerCode: dto.providerCode,
          rounds: dto.rounds,
          betLevel: dto.betLevel,
          betAmount: dto.betAmount,
          currency: dto.currency,
          validFrom: dto.validFrom,
          validUntil: dto.validUntil,
          notes: dto.notes,
        };

        const result = await this.create(createDto, adminId, tenantId);
        results.push(result);
      } catch (error) {
        errors.push({ playerId, error: error.message });
      }
    }

    return {
      created: results.length,
      failed: errors.length,
      freeRounds: results,
      errors,
    };
  }

  /**
   * Cancel a free round
   */
  async cancel(
    dto: CancelFreeRoundDto,
    adminId: string,
    tenantId?: string,
  ): Promise<{ id: string; status: FreeRoundStatus; cancelledAt: Date }> {
    const where: any = { id: dto.freeRoundId };
    if (tenantId) {
      where.tenantId = tenantId;
    }

    const freeRound = await this.freeRoundRepository.findOne({ where });

    if (!freeRound) {
      throw new NotFoundException(`Free round ${dto.freeRoundId} not found`);
    }

    // Validate status - can only cancel PENDING or ACTIVE
    if (![FreeRoundStatus.PENDING, FreeRoundStatus.ACTIVE].includes(freeRound.status)) {
      throw new ConflictException(
        `Cannot cancel free round with status ${freeRound.status}. Only PENDING or ACTIVE rounds can be cancelled.`,
      );
    }

    // Cancel in GSC if registered
    if (freeRound.gscReferenceId && freeRound.providerCode.toUpperCase() === 'GSC') {
      try {
        await this.cancelInGsc(freeRound);
      } catch (error) {
        this.logger.error(`Failed to cancel in GSC: ${error.message}`);
        // Continue with local cancellation
      }
    }

    // Update local record
    const cancelledAt = new Date();
    const isValidUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminId);

    freeRound.status = FreeRoundStatus.CANCELLED;
    freeRound.cancelledAt = cancelledAt;
    freeRound.cancelledBy = isValidUuid ? adminId : (null as any);
    freeRound.cancellationReason = dto.reason || '';

    await this.freeRoundRepository.save(freeRound);

    // Publish Kafka event
    await this.publishEvent('aggregator.freeround.cancelled', {
      id: freeRound.id,
      playerId: freeRound.playerId,
      cancelledBy: adminId,
      reason: dto.reason,
    });

    this.logger.log(`Cancelled free round ${freeRound.id}`);

    return {
      id: freeRound.id,
      status: FreeRoundStatus.CANCELLED,
      cancelledAt,
    };
  }

  /**
   * Update used rounds count (called from GSC callback)
   */
  async updateUsedRounds(
    gscReferenceId: string,
    usedRounds: number,
  ): Promise<void> {
    const freeRound = await this.freeRoundRepository.findOne({
      where: { gscReferenceId },
    });

    if (!freeRound) {
      this.logger.warn(`Free round with GSC reference ${gscReferenceId} not found`);
      return;
    }

    freeRound.usedRounds = usedRounds;

    // Update status if all rounds used
    if (usedRounds >= freeRound.rounds) {
      freeRound.status = FreeRoundStatus.USED;
    }

    await this.freeRoundRepository.save(freeRound);
  }

  /**
   * Expire overdue free rounds (scheduled job)
   */
  async expireOverdueRounds(): Promise<number> {
    const now = new Date();

    const result = await this.freeRoundRepository.update(
      {
        status: FreeRoundStatus.ACTIVE,
        validUntil: LessThan(now),
      },
      {
        status: FreeRoundStatus.EXPIRED,
      },
    );

    const affectedCount = result.affected || 0;
    if (affectedCount > 0) {
      this.logger.log(`Expired ${affectedCount} free rounds`);

      // Publish batch event
      await this.publishEvent('aggregator.freeround.expired.batch', {
        count: affectedCount,
        expiredAt: now.toISOString(),
      });
    }

    return affectedCount;
  }

  /**
   * Activate pending free rounds (scheduled job)
   */
  async activatePendingRounds(): Promise<number> {
    const now = new Date();

    const result = await this.freeRoundRepository.update(
      {
        status: FreeRoundStatus.PENDING,
        validFrom: LessThan(now),
        validUntil: MoreThanOrEqual(now),
      },
      {
        status: FreeRoundStatus.ACTIVE,
      },
    );

    const activatedCount = result.affected || 0;
    if (activatedCount > 0) {
      this.logger.log(`Activated ${activatedCount} pending free rounds`);
    }

    return activatedCount;
  }

  /**
   * Get statistics for free rounds
   */
  async getStatistics(tenantId?: string): Promise<{
    total: number;
    byStatus: Record<FreeRoundStatus, number>;
    totalRoundsAllocated: number;
    totalRoundsUsed: number;
  }> {
    const queryBuilder = this.freeRoundRepository.createQueryBuilder('fr');

    if (tenantId) {
      queryBuilder.where('fr.tenantId = :tenantId', { tenantId });
    }

    // Get counts by status
    const statusCounts = await queryBuilder
      .select('fr.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('SUM(fr.rounds)', 'totalRounds')
      .addSelect('SUM(fr.usedRounds)', 'usedRounds')
      .groupBy('fr.status')
      .getRawMany();

    const byStatus: Record<FreeRoundStatus, number> = {
      [FreeRoundStatus.PENDING]: 0,
      [FreeRoundStatus.ACTIVE]: 0,
      [FreeRoundStatus.USED]: 0,
      [FreeRoundStatus.EXPIRED]: 0,
      [FreeRoundStatus.CANCELLED]: 0,
    };

    let total = 0;
    let totalRoundsAllocated = 0;
    let totalRoundsUsed = 0;

    for (const row of statusCounts) {
      const count = parseInt(row.count, 10);
      byStatus[row.status as FreeRoundStatus] = count;
      total += count;
      totalRoundsAllocated += parseInt(row.totalRounds, 10) || 0;
      totalRoundsUsed += parseInt(row.usedRounds, 10) || 0;
    }

    return {
      total,
      byStatus,
      totalRoundsAllocated,
      totalRoundsUsed,
    };
  }

  // ============ Private Methods ============

  private toResponseDto(freeRound: FreeRound): FreeRoundResponseDto {
    return {
      id: freeRound.id,
      playerId: freeRound.playerId,
      playerUsername: freeRound.playerUsername || '',
      gameId: freeRound.gameId,
      gameName: freeRound.gameName || freeRound.gameId,
      providerCode: freeRound.providerCode,
      rounds: freeRound.rounds,
      usedRounds: freeRound.usedRounds,
      remainingRounds: freeRound.rounds - freeRound.usedRounds,
      betLevel: freeRound.betLevel,
      betAmount: Number(freeRound.betAmount),
      currency: freeRound.currency,
      status: freeRound.status,
      validFrom: freeRound.validFrom.toISOString(),
      validUntil: freeRound.validUntil.toISOString(),
      createdBy: freeRound.createdBy,
      createdAt: freeRound.createdAt.toISOString(),
      notes: freeRound.notes,
    };
  }

  private async registerWithGsc(freeRound: FreeRound): Promise<string> {
    // Use existing GSC free round service to register
    return this.gscFreeRoundService.createFreeRound({
      playerId: freeRound.playerId,
      bonusId: freeRound.id, // Use our ID as reference
      gameIds: [freeRound.gameId],
      rounds: freeRound.rounds,
      betValues: [{ coinValue: 1, betLevel: freeRound.betLevel }],
      currency: freeRound.currency,
      expiresAt: freeRound.validUntil,
    });
  }

  private async cancelInGsc(freeRound: FreeRound): Promise<void> {
    await this.gscFreeRoundService.cancelFreeRound(
      freeRound.playerId,
      freeRound.id,
    );
  }

  private async publishEvent(topic: string, payload: any): Promise<void> {
    // KafkaService doesn't expose generic publish, so we log the event instead
    // In production, extend KafkaService with a generic publish method
    this.logger.log(`Event [${topic}]: ${JSON.stringify(payload)}`);
  }
}
