import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Wallet, WalletType } from './entities/wallet.entity';
import { TransactionService } from '../transaction/transaction.service';
import { TransactionType, TransactionStatus } from '../transaction/entities/transaction.entity';

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(Wallet)
    private walletRepo: Repository<Wallet>,
    private transactionService: TransactionService,
    private dataSource: DataSource,
  ) {}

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

  async getBalance(walletId: string): Promise<number> {
    const wallet = await this.findOne(walletId);
    return wallet.availableBalance;
  }

  async credit(walletId: string, amount: number, type: TransactionType, metadata?: any): Promise<Wallet> {
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { id: walletId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      const balanceBefore = wallet.balance;
      wallet.balance += amount;
      wallet.availableBalance += amount;
      wallet.lastTransactionAt = new Date();

      await manager.save(wallet);

      await this.transactionService.create({
        walletId,
        type,
        amount,
        currency: wallet.currency,
        balanceBefore,
        balanceAfter: wallet.balance,
        status: TransactionStatus.COMPLETED,
        metadata,
      });

      return wallet;
    });
  }

  async debit(walletId: string, amount: number, type: TransactionType, metadata?: any): Promise<Wallet> {
    return this.dataSource.transaction(async (manager) => {
      const wallet = await manager.findOne(Wallet, {
        where: { id: walletId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      if (wallet.availableBalance < amount) {
        throw new BadRequestException('Insufficient balance');
      }

      const balanceBefore = wallet.balance;
      wallet.balance -= amount;
      wallet.availableBalance -= amount;
      wallet.lastTransactionAt = new Date();

      await manager.save(wallet);

      await this.transactionService.create({
        walletId,
        type,
        amount: -amount,
        currency: wallet.currency,
        balanceBefore,
        balanceAfter: wallet.balance,
        status: TransactionStatus.COMPLETED,
        metadata,
      });

      return wallet;
    });
  }

  async reserve(walletId: string, amount: number): Promise<void> {
    const wallet = await this.findOne(walletId);

    if (wallet.availableBalance < amount) {
      throw new BadRequestException('Insufficient balance');
    }

    wallet.availableBalance -= amount;
    wallet.reservedBalance += amount;

    await this.walletRepo.save(wallet);
  }

  async release(walletId: string, amount: number): Promise<void> {
    const wallet = await this.findOne(walletId);

    if (wallet.reservedBalance < amount) {
      throw new BadRequestException('Insufficient reserved balance');
    }

    wallet.reservedBalance -= amount;
    wallet.availableBalance += amount;

    await this.walletRepo.save(wallet);
  }
}
