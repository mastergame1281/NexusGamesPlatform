import { Injectable, NotFoundException, BadRequestException, ForbiddenException, ConflictException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Wallet, WalletType, WalletStatus } from './entities/wallet.entity';
import { Player } from '../player/entities/player.entity';
import { TransactionService } from '../transaction/transaction.service';
import { Transaction, TransactionType, TransactionStatus } from '../transaction/entities/transaction.entity';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    @InjectRepository(Wallet)
    private walletRepo: Repository<Wallet>,
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
    private transactionService: TransactionService,
    private dataSource: DataSource,
    private kafkaService: KafkaService,
  ) {}

  async verifyPlayerTenant(playerId: string, tenantId: string): Promise<void> {
    const player = await this.playerRepo.findOne({ where: { id: playerId }, select: ['id', 'tenantId'] });
    if (!player) {
      throw new NotFoundException(`Player ${playerId} not found`);
    }
    if (player.tenantId !== tenantId) {
      throw new ForbiddenException('Player does not belong to your tenant');
    }
  }

  async verifyWalletTenant(walletId: string, tenantId: string): Promise<void> {
    const wallet = await this.walletRepo.findOne({ where: { id: walletId }, select: ['id', 'playerId'] });
    if (!wallet) {
      throw new NotFoundException(`Wallet ${walletId} not found`);
    }
    await this.verifyPlayerTenant(wallet.playerId, tenantId);
  }

  async createWallet(playerId: string, currency: string, walletType: WalletType): Promise<Wallet> {
    const existing = await this.walletRepo.findOne({
      where: { playerId, currency, walletType },
    });

    if (existing) {
      throw new BadRequestException('Wallet already exists');
    }

    const wallet = this.walletRepo.create({
      playerId,
      currency,
      walletType,
      balance: 0,
      availableBalance: 0,
      reservedBalance: 0,
    });

    return this.walletRepo.save(wallet);
  }

  async findByPlayer(playerId: string): Promise<Wallet[]> {
    return this.walletRepo.find({ where: { playerId } });
  }

  async findOne(id: string): Promise<Wallet> {
    const wallet = await this.walletRepo.findOne({ where: { id } });
    if (!wallet) {
      throw new NotFoundException(`Wallet ${id} not found`);
    }
    return wallet;
  }

  async findByPlayerAndCurrency(
    playerId: string,
    currency: string,
    walletType?: WalletType,
  ): Promise<Wallet> {
    const where: any = { playerId, currency };
    if (walletType) {
      where.walletType = walletType;
    } else {
      where.walletType = WalletType.REAL_MONEY;
    }

    const wallet = await this.walletRepo.findOne({ where });
    if (!wallet) {
      throw new NotFoundException(
        `Wallet not found for player ${playerId} with currency ${currency}`,
      );
    }
    return wallet;
  }

  async getBalance(walletId: string): Promise<number> {
    const wallet = await this.findOne(walletId);
    return wallet.availableBalance;
  }

  async credit(walletId: string, amount: number, type: TransactionType, metadata?: any, outerManager?: any): Promise<Wallet> {
    const run = async (manager: any) => {
      const wallet = await manager.findOne(Wallet, {
        where: { id: walletId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      // Idempotency check AFTER acquiring lock to avoid TOCTOU
      const externalId = metadata?.transactionId || null;
      if (externalId) {
        const existing = await manager.findOne(Transaction, {
          where: { externalId, walletId },
        });
        if (existing) {
          this.logger.warn(
            `Duplicate credit detected for externalId=${externalId} on wallet ${walletId}, returning existing wallet state`,
          );
          return wallet;
        }
      }

      // Allow credits on LOCKED wallets (wins/refunds), but block SUSPENDED/CLOSED
      if (wallet.status === WalletStatus.SUSPENDED || wallet.status === WalletStatus.CLOSED) {
        throw new ForbiddenException(`Cannot credit wallet: wallet is ${wallet.status}`);
      }

      const balanceBefore = Number(wallet.balance);
      wallet.balance = parseFloat((balanceBefore + amount).toFixed(2));
      wallet.availableBalance = parseFloat((Number(wallet.availableBalance) + amount).toFixed(2));
      wallet.lastTransactionAt = new Date();

      await manager.save(wallet);

      // Create transaction record atomically using manager.save() directly
      const txn = manager.create(Transaction, {
        walletId,
        type,
        amount,
        currency: wallet.currency,
        balanceBefore,
        balanceAfter: Number(wallet.balance),
        status: TransactionStatus.COMPLETED,
        externalId,
        metadata,
      });
      await manager.save(txn);

      // Publish Kafka event
      this.kafkaService.publish(KafkaTopics.WALLET_CREDITED, {
        walletId,
        playerId: wallet.playerId,
        amount,
        currency: wallet.currency,
        type,
        balanceBefore,
        balanceAfter: wallet.balance,
        metadata,
      }, wallet.playerId).catch(err => this.logger.error(`Kafka publish failed: ${err.message}`));

      return wallet;
    };
    return outerManager ? run(outerManager) : this.dataSource.transaction(run);
  }

  async debit(walletId: string, amount: number, type: TransactionType, metadata?: any, outerManager?: any): Promise<Wallet> {
    const run = async (manager: any) => {
      const wallet = await manager.findOne(Wallet, {
        where: { id: walletId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      // Idempotency check AFTER acquiring lock to avoid TOCTOU
      const externalId = metadata?.transactionId || null;
      if (externalId) {
        const existing = await manager.findOne(Transaction, {
          where: { externalId, walletId },
        });
        if (existing) {
          this.logger.warn(
            `Duplicate debit detected for externalId=${externalId} on wallet ${walletId}, returning existing wallet state`,
          );
          return wallet;
        }
      }

      // Block debit on LOCKED, SUSPENDED, or CLOSED wallets
      if (wallet.status === WalletStatus.LOCKED || wallet.status === WalletStatus.SUSPENDED || wallet.status === WalletStatus.CLOSED) {
        throw new ForbiddenException(`Cannot debit wallet: wallet is ${wallet.status}`);
      }

      const availableBalance = Number(wallet.availableBalance);
      if (availableBalance < amount) {
        throw new BadRequestException('Insufficient balance');
      }

      const balanceBefore = Number(wallet.balance);
      wallet.balance = parseFloat((balanceBefore - amount).toFixed(2));
      wallet.availableBalance = parseFloat((availableBalance - amount).toFixed(2));
      wallet.lastTransactionAt = new Date();

      await manager.save(wallet);

      // Create transaction record atomically using manager.save() directly
      const txn = manager.create(Transaction, {
        walletId,
        type,
        amount: -amount,
        currency: wallet.currency,
        balanceBefore,
        balanceAfter: Number(wallet.balance),
        status: TransactionStatus.COMPLETED,
        externalId,
        metadata,
      });
      await manager.save(txn);

      // Publish Kafka event
      this.kafkaService.publish(KafkaTopics.WALLET_DEBITED, {
        walletId,
        playerId: wallet.playerId,
        amount,
        currency: wallet.currency,
        type,
        balanceBefore,
        balanceAfter: wallet.balance,
        metadata,
      }, wallet.playerId).catch(err => this.logger.error(`Kafka publish failed: ${err.message}`));

      return wallet;
    };
    return outerManager ? run(outerManager) : this.dataSource.transaction(run);
  }

  async reserve(walletId: string, amount: number, metadata?: any): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { id: walletId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      // Block reserve on LOCKED, SUSPENDED, or CLOSED wallets
      if (wallet.status === WalletStatus.LOCKED || wallet.status === WalletStatus.SUSPENDED || wallet.status === WalletStatus.CLOSED) {
        throw new ForbiddenException(`Cannot reserve funds: wallet is ${wallet.status}`);
      }

      const availableBalance = Number(wallet.availableBalance);
      if (availableBalance < amount) {
        throw new BadRequestException(
          `Insufficient balance. Available: ${availableBalance}, Requested: ${amount}`,
        );
      }

      const balanceBefore = Number(wallet.balance);
      wallet.availableBalance = availableBalance - amount;
      wallet.reservedBalance = Number(wallet.reservedBalance) + amount;
      wallet.lastTransactionAt = new Date();

      await manager.save(wallet);

      // Create RESERVE transaction record for audit trail
      const txn = manager.create(Transaction, {
        walletId,
        type: TransactionType.RESERVE,
        amount,
        currency: wallet.currency,
        balanceBefore,
        balanceAfter: balanceBefore, // balance unchanged, only available/reserved shift
        status: TransactionStatus.COMPLETED,
        metadata: { ...metadata, reservedAmount: amount },
      });
      await manager.save(txn);

      this.logger.log(
        `Reserved ${amount} in wallet ${walletId}. Available: ${wallet.availableBalance}, Reserved: ${wallet.reservedBalance}`,
      );
    });
  }

  async release(walletId: string, amount: number, metadata?: any): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { id: walletId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      const reservedBalance = Number(wallet.reservedBalance);
      if (reservedBalance < amount) {
        throw new BadRequestException(
          `Insufficient reserved balance. Reserved: ${reservedBalance}, Requested: ${amount}`,
        );
      }

      const balanceBefore = Number(wallet.balance);
      wallet.reservedBalance = reservedBalance - amount;
      wallet.availableBalance = Number(wallet.availableBalance) + amount;
      wallet.lastTransactionAt = new Date();

      await manager.save(wallet);

      // Create RELEASE transaction record for audit trail
      const txn = manager.create(Transaction, {
        walletId,
        type: TransactionType.RELEASE,
        amount,
        currency: wallet.currency,
        balanceBefore,
        balanceAfter: balanceBefore, // balance unchanged, only available/reserved shift
        status: TransactionStatus.COMPLETED,
        metadata: { ...metadata, releasedAmount: amount },
      });
      await manager.save(txn);

      this.logger.log(
        `Released ${amount} in wallet ${walletId}. Available: ${wallet.availableBalance}, Reserved: ${wallet.reservedBalance}`,
      );
    });
  }

  /**
   * Commit reserved funds - deducts from both balance and reservedBalance.
   * Used when a pending withdrawal is successfully completed.
   * availableBalance remains unchanged since funds were already reserved.
   */
  async commitReserved(walletId: string, amount: number, type: TransactionType, metadata?: any): Promise<Wallet> {
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { id: walletId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      // Idempotency check AFTER acquiring lock to avoid TOCTOU
      const externalId = metadata?.transactionId || null;
      if (externalId) {
        const existing = await manager.findOne(Transaction, {
          where: { externalId, walletId },
        });
        if (existing) {
          this.logger.warn(
            `Duplicate commitReserved detected for externalId=${externalId} on wallet ${walletId}, returning existing wallet state`,
          );
          return wallet;
        }
      }

      const reservedBalance = Number(wallet.reservedBalance);
      if (reservedBalance < amount) {
        throw new BadRequestException(
          `Insufficient reserved balance. Reserved: ${reservedBalance}, Requested: ${amount}`,
        );
      }

      const balanceBefore = Number(wallet.balance);
      wallet.balance = balanceBefore - amount;
      wallet.reservedBalance = reservedBalance - amount;
      // availableBalance stays the same - funds were already reserved
      wallet.lastTransactionAt = new Date();

      await manager.save(wallet);

      // Create transaction record
      const txn = manager.create(Transaction, {
        walletId,
        type,
        amount: -amount,
        currency: wallet.currency,
        balanceBefore,
        balanceAfter: Number(wallet.balance),
        status: TransactionStatus.COMPLETED,
        metadata: { ...metadata, fromReserved: true },
      });
      await manager.save(txn);

      // Publish Kafka event
      this.kafkaService.publish(KafkaTopics.WALLET_DEBITED, {
        walletId,
        playerId: wallet.playerId,
        amount,
        currency: wallet.currency,
        type,
        balanceBefore,
        balanceAfter: wallet.balance,
        fromReserved: true,
        metadata,
      }, wallet.playerId).catch(err => this.logger.error(`Kafka publish failed: ${err.message}`));

      this.logger.log(
        `Committed reserved ${amount} from wallet ${walletId}. Balance: ${wallet.balance}, Reserved: ${wallet.reservedBalance}, Available: ${wallet.availableBalance}`,
      );

      return wallet;
    });
  }

  async lock(walletId: string, reason: string, lockedBy?: string): Promise<Wallet> {
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { id: walletId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException(`Wallet ${walletId} not found`);
      }

      if (wallet.status === WalletStatus.LOCKED) {
        throw new BadRequestException('Wallet is already locked');
      }

      wallet.status = WalletStatus.LOCKED;
      wallet.metadata = {
        ...wallet.metadata,
        lockReason: reason,
        lockedBy: lockedBy || 'system',
        lockedAt: new Date().toISOString(),
      };

      this.logger.warn(`Wallet ${walletId} locked: ${reason} by ${lockedBy || 'system'}`);
      const saved = await manager.save(wallet);

      // Publish Kafka event
      this.kafkaService.publish(KafkaTopics.WALLET_LOCKED, {
        walletId,
        playerId: wallet.playerId,
        reason,
        lockedBy: lockedBy || 'system',
      }, wallet.playerId).catch(err => this.logger.error(`Kafka publish failed: ${err.message}`));

      return saved;
    });
  }

  async unlock(walletId: string, unlockedBy?: string): Promise<Wallet> {
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { id: walletId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException(`Wallet ${walletId} not found`);
      }

      if (wallet.status !== WalletStatus.LOCKED) {
        throw new BadRequestException('Wallet is not locked');
      }

      wallet.status = WalletStatus.ACTIVE;
      wallet.metadata = {
        ...wallet.metadata,
        unlockedBy: unlockedBy || 'system',
        unlockedAt: new Date().toISOString(),
      };

      this.logger.log(`Wallet ${walletId} unlocked by ${unlockedBy || 'system'}`);
      const saved = await manager.save(wallet);

      // Publish Kafka event
      this.kafkaService.publish(KafkaTopics.WALLET_UNLOCKED, {
        walletId,
        playerId: wallet.playerId,
        unlockedBy: unlockedBy || 'system',
      }, wallet.playerId).catch(err => this.logger.error(`Kafka publish failed: ${err.message}`));

      return saved;
    });
  }
}
