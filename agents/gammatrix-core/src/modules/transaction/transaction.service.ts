import { Injectable, NotFoundException, ConflictException, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, LessThanOrEqual, EntityManager } from 'typeorm';
import { Transaction, TransactionStatus } from './entities/transaction.entity';
import { CreateTransactionDto, UpdateTransactionStatusDto, TransactionQueryDto } from './dto/transaction.dto';
import { Wallet } from '../wallet/entities/wallet.entity';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';

@Injectable()
export class TransactionService {
  private readonly logger = new Logger(TransactionService.name);

  constructor(
    @InjectRepository(Transaction)
    private transactionRepo: Repository<Transaction>,
    @InjectRepository(Wallet)
    private walletRepo: Repository<Wallet>,
    private kafkaService: KafkaService,
  ) {}

  async create(data: Partial<Transaction>, manager?: EntityManager): Promise<Transaction> {
    const repo = manager ? manager.getRepository(Transaction) : this.transactionRepo;
    const transaction = repo.create(data);
    return repo.save(transaction);
  }

  async createTransaction(dto: CreateTransactionDto): Promise<Transaction> {
    if (dto.externalId) {
      const existing = await this.transactionRepo.findOne({
        where: { externalId: dto.externalId },
      });
      if (existing) {
        throw new ConflictException(`Transaction with externalId ${dto.externalId} already exists`);
      }
    }

    const wallet = await this.walletRepo.findOne({ where: { id: dto.walletId } });
    if (!wallet) {
      throw new NotFoundException(`Wallet ${dto.walletId} not found`);
    }

    const transaction = this.transactionRepo.create({
      ...dto,
      balanceBefore: wallet.balance,
      balanceAfter: wallet.balance,
      status: TransactionStatus.PENDING,
    });

    const saved = await this.transactionRepo.save(transaction);
    this.logger.log(`Created transaction ${saved.id} type=${dto.type} amount=${dto.amount}`);

    // Publish Kafka event
    this.kafkaService.publish(KafkaTopics.TRANSACTION_CREATED, {
      transactionId: saved.id,
      walletId: dto.walletId,
      playerId: wallet.playerId,
      type: dto.type,
      amount: dto.amount,
      currency: dto.currency,
      status: saved.status,
      externalId: dto.externalId,
    }, wallet.playerId).catch(err => this.logger.error(`Kafka publish failed: ${err.message}`));

    return saved;
  }

  async findByWallet(walletId: string, tenantId: string, limit = 100): Promise<Transaction[]> {
    limit = Math.min(limit, 500);

    const wallet = await this.walletRepo.findOne({
      where: { id: walletId },
      relations: ['player'],
    });
    if (!wallet) {
      throw new NotFoundException(`Wallet ${walletId} not found`);
    }
    if (wallet.player?.tenantId !== tenantId) {
      throw new ForbiddenException('Access denied: wallet belongs to another tenant');
    }

    return this.transactionRepo.find({
      where: { walletId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async findAll(query: {
    page?: number;
    limit?: number;
    startDate?: string;
    endDate?: string;
    type?: string;
    status?: string;
    playerId?: string;
    currency?: string;
    minAmount?: number;
    maxAmount?: number;
  }, tenantId: string) {
    const page = Math.max(query.page || 1, 1);
    const limit = query.limit || 20;
    const skip = (page - 1) * limit;

    // For playerId filter, we need to find wallets first
    if (query.playerId) {
      const wallets = await this.walletRepo.find({ where: { playerId: query.playerId } });
      const walletIds = wallets.map(w => w.id);
      if (walletIds.length === 0) {
        return { data: [], total: 0, page, limit, totalPages: 0 };
      }
      const qb = this.transactionRepo.createQueryBuilder('t')
        .innerJoinAndSelect('t.wallet', 'w')
        .innerJoin('w.player', 'p')
        .addSelect(['p.id', 'p.username', 'p.firstName', 'p.lastName', 'p.email'])
        .where('t.walletId IN (:...walletIds)', { walletIds })
        .andWhere('p.tenantId = :tenantId', { tenantId });

      if (query.type) {
        qb.andWhere('t.type = :type', { type: query.type });
      }
      if (query.status) {
        qb.andWhere('t.status = :status', { status: query.status });
      }
      if (query.startDate) {
        qb.andWhere('t.createdAt >= :startDate', { startDate: new Date(query.startDate) });
      }
      if (query.endDate) {
        qb.andWhere('t.createdAt <= :endDate', { endDate: new Date(query.endDate) });
      }
      if (query.currency) {
        qb.andWhere('t.currency = :currency', { currency: query.currency });
      }
      if (query.minAmount != null) {
        qb.andWhere('t.amount >= :minAmount', { minAmount: query.minAmount });
      }
      if (query.maxAmount != null) {
        qb.andWhere('t.amount <= :maxAmount', { maxAmount: query.maxAmount });
      }

      const [raw, total] = await qb
        .orderBy('t.createdAt', 'DESC')
        .skip(skip)
        .take(limit)
        .getManyAndCount();

      const data = raw.map(t => this.mapTransactionWithPlayer(t));
      return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
    }

    // Queries without playerId filter
    const qb = this.transactionRepo.createQueryBuilder('t')
      .innerJoinAndSelect('t.wallet', 'w')
      .innerJoin('w.player', 'p')
      .addSelect(['p.id', 'p.username', 'p.firstName', 'p.lastName', 'p.email'])
      .where('p.tenantId = :tenantId', { tenantId });

    if (query.type) {
      qb.andWhere('t.type = :type', { type: query.type });
    }
    if (query.status) {
      qb.andWhere('t.status = :status', { status: query.status });
    }
    if (query.startDate) {
      qb.andWhere('t.createdAt >= :startDate', { startDate: new Date(query.startDate) });
    }
    if (query.endDate) {
      qb.andWhere('t.createdAt <= :endDate', { endDate: new Date(query.endDate) });
    }
    if (query.currency) {
      qb.andWhere('t.currency = :currency', { currency: query.currency });
    }
    if (query.minAmount != null) {
      qb.andWhere('t.amount >= :minAmount', { minAmount: query.minAmount });
    }
    if (query.maxAmount != null) {
      qb.andWhere('t.amount <= :maxAmount', { maxAmount: query.maxAmount });
    }

    const [raw, total] = await qb
      .orderBy('t.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const data = raw.map(t => this.mapTransactionWithPlayer(t));
    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  private mapTransactionWithPlayer(transaction: Transaction) {
    const player = (transaction as any).wallet?.player;
    return {
      ...transaction,
      playerId: player?.id || transaction.wallet?.playerId,
      playerUsername: player?.username || null,
      playerFirstName: player?.firstName || null,
      playerLastName: player?.lastName || null,
      playerEmail: player?.email || null,
      wallet: transaction.wallet ? {
        id: transaction.wallet.id,
        playerId: transaction.wallet.playerId,
        walletType: transaction.wallet.walletType,
        currency: transaction.wallet.currency,
        balance: transaction.wallet.balance,
      } : undefined,
    };
  }

  async findByPlayer(playerId: string, query: TransactionQueryDto, tenantId: string) {
    const wallets = await this.walletRepo.find({
      where: { playerId },
      relations: ['player'],
    });

    // Verify the player belongs to this tenant
    if (wallets.length > 0 && wallets[0].player?.tenantId !== tenantId) {
      throw new ForbiddenException('Access denied: player belongs to another tenant');
    }

    const walletIds = wallets.map(w => w.id);

    if (walletIds.length === 0) {
      return { data: [], total: 0, limit: query.limit, offset: query.offset };
    }

    const qb = this.transactionRepo.createQueryBuilder('t')
      .where('t.walletId IN (:...walletIds)', { walletIds });

    if (query.type) {
      qb.andWhere('t.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('t.status = :status', { status: query.status });
    }

    if (query.from) {
      qb.andWhere('t.createdAt >= :from', { from: new Date(query.from) });
    }

    if (query.to) {
      qb.andWhere('t.createdAt <= :to', { to: new Date(query.to) });
    }

    const [data, total] = await qb
      .orderBy('t.createdAt', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 100)
      .getManyAndCount();

    return {
      data,
      total,
      limit: query.limit || 100,
      offset: query.offset || 0,
    };
  }

  async getUserStats(userId: string, tenantId: string): Promise<{
    totalTransactions: number;
    byType: Record<string, { count: number; totalAmount: number }>;
    byStatus: Record<string, number>;
  }> {
    const wallets = await this.walletRepo.find({
      where: { playerId: userId },
      relations: ['player'],
    });

    // Verify the player belongs to this tenant
    if (wallets.length > 0 && wallets[0].player?.tenantId !== tenantId) {
      throw new ForbiddenException('Access denied: player belongs to another tenant');
    }

    const walletIds = wallets.map(w => w.id);

    if (walletIds.length === 0) {
      return { totalTransactions: 0, byType: {}, byStatus: {} };
    }

    // Aggregate by type
    const typeStats = await this.transactionRepo
      .createQueryBuilder('t')
      .select('t.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(t.amount), 0)', 'totalAmount')
      .where('t.walletId IN (:...walletIds)', { walletIds })
      .groupBy('t.type')
      .getRawMany();

    // Aggregate by status
    const statusStats = await this.transactionRepo
      .createQueryBuilder('t')
      .select('t.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('t.walletId IN (:...walletIds)', { walletIds })
      .groupBy('t.status')
      .getRawMany();

    const byType: Record<string, { count: number; totalAmount: number }> = {};
    let totalTransactions = 0;
    for (const row of typeStats) {
      byType[row.type] = {
        count: parseInt(row.count, 10),
        totalAmount: parseFloat(row.totalAmount),
      };
      totalTransactions += parseInt(row.count, 10);
    }

    const byStatus: Record<string, number> = {};
    for (const row of statusStats) {
      byStatus[row.status] = parseInt(row.count, 10);
    }

    return { totalTransactions, byType, byStatus };
  }

  private applyDateAndTenantFilters(
    qb: ReturnType<Repository<Transaction>['createQueryBuilder']>,
    filters: { startDate?: string; endDate?: string },
    tenantId: string,
  ) {
    qb.innerJoin('t.wallet', 'w')
      .innerJoin('w.player', 'p')
      .andWhere('p.tenantId = :tenantId', { tenantId });
    if (filters.startDate) {
      qb.andWhere('t.createdAt >= :startDate', { startDate: new Date(filters.startDate) });
    }
    if (filters.endDate) {
      qb.andWhere('t.createdAt <= :endDate', { endDate: new Date(filters.endDate) });
    }
  }

  async getStatsSummary(
    filters: { startDate?: string; endDate?: string },
    tenantId: string,
  ) {
    const qb = this.transactionRepo.createQueryBuilder('t')
      .select('t.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(t.amount), 0)', 'totalAmount');

    this.applyDateAndTenantFilters(qb, filters, tenantId);

    const rows = await qb.groupBy('t.type').getRawMany();

    let totalCount = 0;
    let totalAmount = 0;
    const byType: Record<string, { count: number; totalAmount: number }> = {};

    for (const row of rows) {
      const count = parseInt(row.count, 10);
      const amount = parseFloat(row.totalAmount);
      byType[row.type] = { count, totalAmount: amount };
      totalCount += count;
      totalAmount += amount;
    }

    return { totalCount, totalAmount, byType };
  }

  async getStatsByProvider(
    filters: { startDate?: string; endDate?: string },
    tenantId: string,
  ) {
    const qb = this.transactionRepo.createQueryBuilder('t')
      .select('COALESCE(t.paymentProvider, \'unknown\')', 'provider')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(t.amount), 0)', 'totalAmount');

    this.applyDateAndTenantFilters(qb, filters, tenantId);

    const rows = await qb.groupBy('t.paymentProvider').getRawMany();

    return rows.map(row => ({
      provider: row.provider,
      count: parseInt(row.count, 10),
      totalAmount: parseFloat(row.totalAmount),
    }));
  }

  async getStatsByStatus(
    filters: { startDate?: string; endDate?: string },
    tenantId: string,
  ) {
    const qb = this.transactionRepo.createQueryBuilder('t')
      .select('t.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(t.amount), 0)', 'totalAmount');

    this.applyDateAndTenantFilters(qb, filters, tenantId);

    const rows = await qb.groupBy('t.status').getRawMany();

    return rows.map(row => ({
      status: row.status,
      count: parseInt(row.count, 10),
      totalAmount: parseFloat(row.totalAmount),
    }));
  }

  async getStatsVolume(
    filters: { startDate?: string; endDate?: string; interval: string },
    tenantId: string,
  ) {
    const validIntervals = ['daily', 'weekly', 'monthly'];
    const interval = validIntervals.includes(filters.interval) ? filters.interval : 'daily';
    const truncUnit = interval === 'monthly' ? 'month'
      : interval === 'weekly' ? 'week'
      : 'day';

    const qb = this.transactionRepo.createQueryBuilder('t')
      .select(`DATE_TRUNC('${truncUnit}', t.created_at)`, 'period')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(t.amount), 0)', 'totalAmount');

    this.applyDateAndTenantFilters(qb, filters, tenantId);

    const rows = await qb
      .groupBy('period')
      .orderBy('period', 'ASC')
      .getRawMany();

    return rows.map(row => ({
      period: row.period,
      count: parseInt(row.count, 10),
      totalAmount: parseFloat(row.totalAmount),
    }));
  }

  async findOne(id: string, tenantId?: string): Promise<Transaction> {
    const transaction = await this.transactionRepo.findOne({
      where: { id },
      relations: ['wallet', 'wallet.player'],
    });
    if (!transaction) {
      throw new NotFoundException(`Transaction ${id} not found`);
    }
    if (tenantId && (transaction as any).wallet?.player?.tenantId !== tenantId) {
      throw new ForbiddenException('Access denied: transaction belongs to another tenant');
    }
    return transaction;
  }

  async updateStatus(id: string, dto: UpdateTransactionStatusDto): Promise<Transaction> {
    const transaction = await this.findOne(id);

    transaction.status = dto.status;
    if (dto.errorCode) transaction.errorCode = dto.errorCode;
    if (dto.errorMessage) transaction.errorMessage = dto.errorMessage;
    if (dto.metadata) transaction.metadata = { ...transaction.metadata, ...dto.metadata };

    if (dto.status === TransactionStatus.COMPLETED) {
      transaction.processedAt = new Date();
    }

    const updated = await this.transactionRepo.save(transaction);
    this.logger.log(`Updated transaction ${id} status to ${dto.status}`);

    // Publish Kafka event based on status
    const topic = dto.status === TransactionStatus.COMPLETED
      ? KafkaTopics.TRANSACTION_COMPLETED
      : dto.status === TransactionStatus.FAILED
        ? KafkaTopics.TRANSACTION_FAILED
        : null;

    if (topic) {
      this.kafkaService.publish(topic, {
        transactionId: updated.id,
        walletId: updated.walletId,
        status: updated.status,
        errorCode: updated.errorCode,
        errorMessage: updated.errorMessage,
      }, updated.walletId).catch(err => this.logger.error(`Kafka publish failed: ${err.message}`));
    }

    return updated;
  }
}
