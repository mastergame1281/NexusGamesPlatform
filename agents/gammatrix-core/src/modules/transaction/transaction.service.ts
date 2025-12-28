import { Injectable, NotFoundException, ConflictException, Logger } from '@nestjs/common';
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

  async findByWallet(walletId: string, limit = 100): Promise<Transaction[]> {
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
  }, tenantId?: string) {
    const page = query.page || 0;
    const limit = query.limit || 20;

    // Build where conditions
    const whereConditions: any = {};

    if (query.type) {
      whereConditions.type = query.type;
    }

    if (query.status) {
      whereConditions.status = query.status;
    }

    // For playerId filter, we need to find wallets first
    if (query.playerId) {
      const wallets = await this.walletRepo.find({ where: { playerId: query.playerId } });
      const walletIds = wallets.map(w => w.id);
      if (walletIds.length === 0) {
        return { data: [], total: 0, page, limit, totalPages: 0 };
      }
      // Use query builder only for wallet filter
      const qb = this.transactionRepo.createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .where('t.wallet_id IN (:...walletIds)', { walletIds });

      if (tenantId) {
        qb.andWhere('p.tenant_id = :tenantId', { tenantId });
      }

      if (query.type) {
        qb.andWhere('t.type = :type', { type: query.type });
      }
      if (query.status) {
        qb.andWhere('t.status = :status', { status: query.status });
      }
      if (query.startDate) {
        qb.andWhere('t.created_at >= :startDate', { startDate: new Date(query.startDate) });
      }
      if (query.endDate) {
        qb.andWhere('t.created_at <= :endDate', { endDate: new Date(query.endDate) });
      }

      const [data, total] = await qb
        .orderBy('t.created_at', 'DESC')
        .skip(page * limit)
        .take(limit)
        .getManyAndCount();

      return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
    }

    // Use simple find for queries without playerId filter
    const qb = this.transactionRepo.createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id');

    if (tenantId) {
      qb.andWhere('p.tenant_id = :tenantId', { tenantId });
    }

    if (query.type) {
      qb.andWhere('t.type = :type', { type: query.type });
    }
    if (query.status) {
      qb.andWhere('t.status = :status', { status: query.status });
    }
    if (query.startDate) {
      qb.andWhere('t.created_at >= :startDate', { startDate: new Date(query.startDate) });
    }
    if (query.endDate) {
      qb.andWhere('t.created_at <= :endDate', { endDate: new Date(query.endDate) });
    }

    const [data, total] = await qb
      .orderBy('t.created_at', 'DESC')
      .skip(page * limit)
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

  async findByPlayer(playerId: string, query: TransactionQueryDto) {
    const wallets = await this.walletRepo.find({ where: { playerId } });
    const walletIds = wallets.map(w => w.id);

    if (walletIds.length === 0) {
      return { data: [], total: 0, limit: query.limit, offset: query.offset };
    }

    const qb = this.transactionRepo.createQueryBuilder('t')
      .where('t.wallet_id IN (:...walletIds)', { walletIds });

    if (query.type) {
      qb.andWhere('t.type = :type', { type: query.type });
    }

    if (query.status) {
      qb.andWhere('t.status = :status', { status: query.status });
    }

    if (query.from) {
      qb.andWhere('t.created_at >= :from', { from: new Date(query.from) });
    }

    if (query.to) {
      qb.andWhere('t.created_at <= :to', { to: new Date(query.to) });
    }

    const [data, total] = await qb
      .orderBy('t.created_at', 'DESC')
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

  async findOne(id: string): Promise<Transaction> {
    const transaction = await this.transactionRepo.findOne({ where: { id } });
    if (!transaction) {
      throw new NotFoundException(`Transaction ${id} not found`);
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
